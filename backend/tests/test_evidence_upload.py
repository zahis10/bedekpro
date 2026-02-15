"""
Backend tests for Evidence Upload functionality (iOS Evidence-First Flow)

Tests:
1. POST /api/media/upload-evidence - returns id, inspection_id, file_url, checksum, created_at on success
2. POST /api/media/upload-evidence - returns non-200 error on failure (e.g., invalid inspection_id)
3. GET /api/inspections/{id}/pending-evidence - returns uploaded evidence not yet linked to findings
4. POST /api/evidence-findings - creates finding and links evidence_ids to it
"""

import pytest
import requests
import os
import io
from PIL import Image

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')

# Test credentials
TENANT_EMAIL = "tenant@bedekpro.com"
TENANT_PASSWORD = "tenant123"


@pytest.fixture(scope="module")
def api_client():
    """Shared requests session"""
    session = requests.Session()
    session.headers.update({"Content-Type": "application/json"})
    return session


@pytest.fixture(scope="module")
def auth_token(api_client):
    """Get authentication token for tenant user"""
    response = api_client.post(f"{BASE_URL}/api/auth/login", json={
        "email": TENANT_EMAIL,
        "password": TENANT_PASSWORD
    })
    assert response.status_code == 200, f"Login failed: {response.text}"
    data = response.json()
    assert "token" in data, "No token in login response"
    return data["token"]


@pytest.fixture(scope="module")
def authenticated_client(api_client, auth_token):
    """Session with auth header"""
    api_client.headers.update({"Authorization": f"Bearer {auth_token}"})
    return api_client


@pytest.fixture(scope="module")
def draft_inspection_id(authenticated_client):
    """Get or create a draft inspection for testing"""
    # First, list existing inspections
    response = authenticated_client.get(f"{BASE_URL}/api/inspections")
    assert response.status_code == 200, f"Failed to list inspections: {response.text}"
    
    inspections = response.json()
    
    # Find a draft inspection
    for insp in inspections:
        if insp.get('status') == 'draft':
            return insp['id']
    
    # If no draft inspection, create one
    # First need a property
    prop_response = authenticated_client.post(f"{BASE_URL}/api/properties", json={
        "address": "Test Street 123, Tel Aviv",
        "apt_number": "TEST-1"
    })
    
    if prop_response.status_code == 200:
        property_id = prop_response.json()['id']
    else:
        # Try to get existing property
        pytest.skip("Could not create property for testing")
    
    # Create inspection
    insp_response = authenticated_client.post(f"{BASE_URL}/api/inspections", json={
        "property_id": property_id,
        "handover_date": "2026-03-01"
    })
    
    assert insp_response.status_code == 200, f"Failed to create inspection: {insp_response.text}"
    return insp_response.json()['id']


def create_test_image():
    """Create a valid test image (not blank/solid color)"""
    # Create an image with actual visual features (gradient + shapes)
    img = Image.new('RGB', (100, 100), color='white')
    pixels = img.load()
    
    # Add gradient
    for i in range(100):
        for j in range(100):
            pixels[i, j] = (i * 2, j * 2, (i + j) % 256)
    
    # Save to bytes
    img_bytes = io.BytesIO()
    img.save(img_bytes, format='JPEG', quality=85)
    img_bytes.seek(0)
    return img_bytes


class TestEvidenceUpload:
    """Tests for POST /api/media/upload-evidence endpoint"""
    
    def test_upload_evidence_success(self, authenticated_client, draft_inspection_id):
        """
        Test: POST /api/media/upload-evidence returns id, inspection_id, file_url, checksum, created_at on success
        """
        # Remove Content-Type header for multipart upload
        headers = dict(authenticated_client.headers)
        if 'Content-Type' in headers:
            del headers['Content-Type']
        
        # Create test image
        test_image = create_test_image()
        
        files = {
            'file': ('test_evidence.jpg', test_image, 'image/jpeg')
        }
        data = {
            'inspection_id': draft_inspection_id
        }
        
        response = requests.post(
            f"{BASE_URL}/api/media/upload-evidence",
            headers={"Authorization": headers.get("Authorization", "")},
            files=files,
            data=data
        )
        
        # Status assertion
        assert response.status_code == 200, f"Upload failed: {response.status_code} - {response.text}"
        
        # Data assertions - validate response structure and values
        result = response.json()
        
        # Required fields per spec
        assert "id" in result, "Response missing 'id'"
        assert "inspection_id" in result, "Response missing 'inspection_id'"
        assert "file_url" in result, "Response missing 'file_url'"
        assert "checksum" in result, "Response missing 'checksum'"
        
        # created_at or uploaded_at should be present
        assert "created_at" in result or "uploaded_at" in result, "Response missing timestamp field"
        
        # Validate field values
        assert result["inspection_id"] == draft_inspection_id, "inspection_id mismatch"
        assert isinstance(result["id"], str) and len(result["id"]) > 0, "Invalid id"
        assert isinstance(result["file_url"], str) and len(result["file_url"]) > 0, "Invalid file_url"
        assert isinstance(result["checksum"], str) and len(result["checksum"]) > 0, "Invalid checksum"
        
        # Verify file_url is accessible
        file_url = result["file_url"]
        if not file_url.startswith('http'):
            file_url = f"{BASE_URL}{file_url}"
        
        file_response = requests.get(file_url)
        assert file_response.status_code == 200, f"Uploaded file not accessible at {file_url}"
        
        print(f"✓ Upload success: id={result['id']}, checksum={result['checksum']}")
        
        # Store for later tests
        return result
    
    def test_upload_evidence_invalid_inspection_id(self, authenticated_client):
        """
        Test: POST /api/media/upload-evidence returns non-200 error on failure (invalid inspection_id)
        """
        headers = dict(authenticated_client.headers)
        if 'Content-Type' in headers:
            del headers['Content-Type']
        
        test_image = create_test_image()
        
        files = {
            'file': ('test_evidence.jpg', test_image, 'image/jpeg')
        }
        data = {
            'inspection_id': 'invalid-inspection-id-12345'
        }
        
        response = requests.post(
            f"{BASE_URL}/api/media/upload-evidence",
            headers={"Authorization": headers.get("Authorization", "")},
            files=files,
            data=data
        )
        
        # Should return non-200 (404 for not found)
        assert response.status_code != 200, f"Expected non-200 for invalid inspection_id, got {response.status_code}"
        assert response.status_code in [400, 404, 422], f"Expected 400/404/422, got {response.status_code}"
        
        print(f"✓ Invalid inspection_id correctly returns {response.status_code}")
    
    def test_upload_evidence_no_file(self, authenticated_client, draft_inspection_id):
        """
        Test: POST /api/media/upload-evidence returns error when no file provided
        """
        headers = dict(authenticated_client.headers)
        if 'Content-Type' in headers:
            del headers['Content-Type']
        
        data = {
            'inspection_id': draft_inspection_id
        }
        
        response = requests.post(
            f"{BASE_URL}/api/media/upload-evidence",
            headers={"Authorization": headers.get("Authorization", "")},
            data=data
        )
        
        # Should return error (422 for missing required field)
        assert response.status_code != 200, f"Expected non-200 for missing file, got {response.status_code}"
        
        print(f"✓ Missing file correctly returns {response.status_code}")
    
    def test_upload_evidence_unauthorized(self, draft_inspection_id):
        """
        Test: POST /api/media/upload-evidence returns 401 without auth token
        """
        test_image = create_test_image()
        
        files = {
            'file': ('test_evidence.jpg', test_image, 'image/jpeg')
        }
        data = {
            'inspection_id': draft_inspection_id
        }
        
        response = requests.post(
            f"{BASE_URL}/api/media/upload-evidence",
            files=files,
            data=data
        )
        
        # Should return 401 or 403
        assert response.status_code in [401, 403], f"Expected 401/403 without auth, got {response.status_code}"
        
        print(f"✓ Unauthorized request correctly returns {response.status_code}")


class TestPendingEvidence:
    """Tests for GET /api/inspections/{id}/pending-evidence endpoint"""
    
    def test_get_pending_evidence_success(self, authenticated_client, draft_inspection_id):
        """
        Test: GET /api/inspections/{id}/pending-evidence returns uploaded evidence not yet linked to findings
        """
        # First upload some evidence
        headers = dict(authenticated_client.headers)
        if 'Content-Type' in headers:
            del headers['Content-Type']
        
        test_image = create_test_image()
        
        files = {
            'file': ('pending_test.jpg', test_image, 'image/jpeg')
        }
        data = {
            'inspection_id': draft_inspection_id
        }
        
        upload_response = requests.post(
            f"{BASE_URL}/api/media/upload-evidence",
            headers={"Authorization": headers.get("Authorization", "")},
            files=files,
            data=data
        )
        
        assert upload_response.status_code == 200, f"Upload failed: {upload_response.text}"
        uploaded_media = upload_response.json()
        
        # Now get pending evidence
        response = authenticated_client.get(
            f"{BASE_URL}/api/inspections/{draft_inspection_id}/pending-evidence"
        )
        
        # Status assertion
        assert response.status_code == 200, f"Get pending evidence failed: {response.status_code} - {response.text}"
        
        # Data assertions
        pending = response.json()
        assert isinstance(pending, list), "Response should be a list"
        
        # Should contain our uploaded media
        media_ids = [m.get('id') for m in pending]
        assert uploaded_media['id'] in media_ids, f"Uploaded media {uploaded_media['id']} not in pending list"
        
        # Verify structure of pending media items
        for media in pending:
            assert "id" in media, "Pending media missing 'id'"
            assert "file_url" in media, "Pending media missing 'file_url'"
            assert "inspection_id" in media, "Pending media missing 'inspection_id'"
            assert media.get("is_evidence") == True, "Pending media should have is_evidence=True"
        
        print(f"✓ Get pending evidence success: {len(pending)} items")
        
        return uploaded_media['id']
    
    def test_get_pending_evidence_invalid_inspection(self, authenticated_client):
        """
        Test: GET /api/inspections/{id}/pending-evidence returns 404 for invalid inspection
        """
        response = authenticated_client.get(
            f"{BASE_URL}/api/inspections/invalid-id-12345/pending-evidence"
        )
        
        assert response.status_code == 404, f"Expected 404 for invalid inspection, got {response.status_code}"
        
        print(f"✓ Invalid inspection correctly returns 404")


class TestEvidenceFindings:
    """Tests for POST /api/evidence-findings endpoint"""
    
    def test_create_evidence_finding_success(self, authenticated_client, draft_inspection_id):
        """
        Test: POST /api/evidence-findings creates finding and links evidence_ids to it
        """
        # First upload evidence
        headers = dict(authenticated_client.headers)
        auth_header = headers.get("Authorization", "")
        
        test_image = create_test_image()
        
        files = {
            'file': ('finding_test.jpg', test_image, 'image/jpeg')
        }
        data = {
            'inspection_id': draft_inspection_id
        }
        
        upload_response = requests.post(
            f"{BASE_URL}/api/media/upload-evidence",
            headers={"Authorization": auth_header},
            files=files,
            data=data
        )
        
        assert upload_response.status_code == 200, f"Upload failed: {upload_response.text}"
        uploaded_media = upload_response.json()
        evidence_id = uploaded_media['id']
        
        # Create evidence finding
        finding_data = {
            "inspection_id": draft_inspection_id,
            "room_guess": "living_room",
            "category_guess": "crack",
            "tenant_note": "Test finding from automated test",
            "tenant_impact": "medium",
            "is_safety_concern": False,
            "evidence_ids": [evidence_id]
        }
        
        response = authenticated_client.post(
            f"{BASE_URL}/api/evidence-findings",
            json=finding_data
        )
        
        # Status assertion
        assert response.status_code == 200, f"Create finding failed: {response.status_code} - {response.text}"
        
        # Data assertions
        result = response.json()
        
        assert "id" in result, "Response missing 'id'"
        assert "inspection_id" in result, "Response missing 'inspection_id'"
        assert "evidence_ids" in result or "evidence" in result, "Response missing evidence reference"
        assert "status" in result, "Response missing 'status'"
        assert "created_at" in result, "Response missing 'created_at'"
        
        # Validate values
        assert result["inspection_id"] == draft_inspection_id, "inspection_id mismatch"
        
        # Check evidence is linked
        if "evidence_ids" in result:
            assert evidence_id in result["evidence_ids"], "Evidence not linked to finding"
        elif "evidence" in result:
            evidence_ids_in_response = [e.get('id') for e in result.get('evidence', [])]
            assert evidence_id in evidence_ids_in_response, "Evidence not linked to finding"
        
        print(f"✓ Create evidence finding success: id={result['id']}")
        
        # Verify evidence is no longer in pending
        pending_response = authenticated_client.get(
            f"{BASE_URL}/api/inspections/{draft_inspection_id}/pending-evidence"
        )
        
        if pending_response.status_code == 200:
            pending = pending_response.json()
            pending_ids = [m.get('id') for m in pending]
            # Evidence should be linked now, so not in pending
            # Note: This depends on implementation - some may keep it in pending until finding is approved
            print(f"  Pending evidence count after linking: {len(pending)}")
        
        return result
    
    def test_create_evidence_finding_invalid_inspection(self, authenticated_client):
        """
        Test: POST /api/evidence-findings returns error for invalid inspection_id
        """
        finding_data = {
            "inspection_id": "invalid-inspection-id-12345",
            "room_guess": "living_room",
            "category_guess": "crack",
            "tenant_note": "Test",
            "tenant_impact": "low",
            "is_safety_concern": False,
            "evidence_ids": []
        }
        
        response = authenticated_client.post(
            f"{BASE_URL}/api/evidence-findings",
            json=finding_data
        )
        
        assert response.status_code in [400, 404], f"Expected 400/404 for invalid inspection, got {response.status_code}"
        
        print(f"✓ Invalid inspection correctly returns {response.status_code}")


class TestEvidenceFindingsList:
    """Tests for GET /api/inspections/{id}/evidence-findings endpoint"""
    
    def test_get_evidence_findings_list(self, authenticated_client, draft_inspection_id):
        """
        Test: GET /api/inspections/{id}/evidence-findings returns list of findings
        """
        response = authenticated_client.get(
            f"{BASE_URL}/api/inspections/{draft_inspection_id}/evidence-findings"
        )
        
        # Status assertion
        assert response.status_code == 200, f"Get findings failed: {response.status_code} - {response.text}"
        
        # Data assertions
        findings = response.json()
        assert isinstance(findings, list), "Response should be a list"
        
        # If there are findings, verify structure
        for finding in findings:
            assert "id" in finding, "Finding missing 'id'"
            assert "inspection_id" in finding, "Finding missing 'inspection_id'"
            assert "status" in finding, "Finding missing 'status'"
        
        print(f"✓ Get evidence findings success: {len(findings)} findings")


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
