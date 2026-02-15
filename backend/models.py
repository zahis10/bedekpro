from pydantic import BaseModel, Field, EmailStr, ConfigDict
from typing import Optional, List, Dict, Any
from datetime import datetime

class UserCreate(BaseModel):
    email: EmailStr
    password: str
    name: str
    phone: Optional[str] = None
    role: str = 'tenant'  # tenant, reviewer, admin

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class UserResponse(BaseModel):
    id: str
    email: str
    name: str
    phone: Optional[str] = None
    role: str

class TokenResponse(BaseModel):
    token: str
    user: UserResponse

class PropertyCreate(BaseModel):
    address: str
    apt_number: str

class PropertyResponse(BaseModel):
    id: str
    address: str
    apt_number: str
    tenant_id: str
    created_at: str

class InspectionCreate(BaseModel):
    property_id: str
    handover_date: str

class InspectionUpdate(BaseModel):
    status: Optional[str] = None
    handover_date: Optional[str] = None

class InspectionResponse(BaseModel):
    id: str
    property_id: str
    tenant_id: str
    status: str
    handover_date: str
    created_at: str
    updated_at: str
    property: Optional[PropertyResponse] = None
    rooms: Optional[List[Any]] = None

class RoomCreate(BaseModel):
    inspection_id: str
    room_type: str
    name: str
    min_media_count: Optional[int] = 0  # No minimum enforced at room level


class RoomStatusUpdate(BaseModel):
    """For marking room as 'no defects' or reopening"""
    status: str  # 'no_defects' or 'open'
    note: Optional[str] = None

class MediaAssetResponse(BaseModel):
    id: str
    room_id: Optional[str] = None  # Optional for evidence uploads before room assignment
    inspection_id: Optional[str] = None  # For evidence-first flow
    finding_id: Optional[str] = None  # For linking to findings
    file_url: str
    thumbnail_url: str
    type: str
    checksum: Optional[str] = None  # MD5 hash for verification
    metadata: Dict[str, Any]
    uploaded_at: str
    created_at: Optional[str] = None  # Alias for uploaded_at for consistency

class FindingResponse(BaseModel):
    id: str
    room_id: str
    category: str
    description: str
    severity: str
    confidence: str
    ai_generated: bool
    status: str
    created_at: str
    updated_at: Optional[str] = None

class RoomResponse(BaseModel):
    id: str
    inspection_id: str
    room_type: str
    name: str
    min_media_count: int
    status: str = 'open'  # 'open' or 'no_defects'
    status_note: Optional[str] = None
    status_updated_at: Optional[str] = None
    created_at: str
    media: List[MediaAssetResponse] = []
    findings: List[FindingResponse] = []

class FindingCreate(BaseModel):
    room_id: str
    category: str
    description: str
    severity: str
    confidence: Optional[str] = 'high'
    ai_generated: Optional[bool] = False

# NEW: Evidence-first tenant finding input
class TenantEvidenceCreate(BaseModel):
    """Tenant creates finding with just evidence + simple metadata"""
    inspection_id: str
    room_id: Optional[str] = None  # Optional - can be "not_sure"
    room_guess: Optional[str] = None  # "living_room", "kitchen", "not_sure"
    category_guess: Optional[str] = None  # "wall_damage", "plumbing", "not_sure"
    tenant_note: Optional[str] = None  # Short description from tenant
    tenant_impact: Optional[str] = 'medium'  # "low", "medium", "high"
    is_safety_concern: Optional[bool] = False
    evidence_ids: List[str] = []  # Media asset IDs

class AISuggestion(BaseModel):
    """AI-generated suggestions for reviewer validation"""
    suggested_room: Optional[str] = None
    suggested_category: Optional[str] = None
    suggested_severity: Optional[str] = None
    suggested_description: Optional[str] = None
    standard_refs: List[Dict[str, Any]] = []  # [{standard_id, section, text, confidence}]
    clause_refs: List[Dict[str, Any]] = []  # [{clause_id, text, confidence}]
    confidence: Optional[str] = 'medium'  # Overall confidence
    requires_reviewer: bool = True

class ReviewerFinal(BaseModel):
    """Reviewer-finalized professional fields"""
    final_category: Optional[str] = None
    final_severity: Optional[str] = None
    final_description: Optional[str] = None
    final_standard_refs: List[str] = []
    final_clause_refs: List[str] = []
    legal_notes: Optional[str] = None
    approved_by: Optional[str] = None
    approved_at: Optional[str] = None

class EvidenceFindingResponse(BaseModel):
    """Full finding with tenant input + AI suggestions + reviewer finals"""
    id: str
    inspection_id: str
    room_id: Optional[str] = None
    room_guess: Optional[str] = None
    category_guess: Optional[str] = None
    tenant_note: Optional[str] = None
    tenant_impact: Optional[str] = None
    is_safety_concern: bool = False
    evidence: List[MediaAssetResponse] = []
    ai_suggestions: Optional[AISuggestion] = None
    reviewer_final: Optional[ReviewerFinal] = None
    status: str  # draft, processing, pending_review, approved, rejected
    created_at: str
    updated_at: Optional[str] = None

class FindingUpdate(BaseModel):
    category: Optional[str] = None
    description: Optional[str] = None
    severity: Optional[str] = None
    confidence: Optional[str] = None
    status: Optional[str] = None

class ExpertReviewCreate(BaseModel):
    finding_id: str
    status: str  # approved, rejected, needs_revision
    comments: Optional[str] = None

class ExpertReviewResponse(BaseModel):
    id: str
    finding_id: str
    reviewer_id: str
    status: str
    comments: Optional[str] = None
    reviewed_at: str

class ReportResponse(BaseModel):
    id: str
    inspection_id: str
    pdf_url: str
    generated_by: str
    generated_at: str

class AuditLogResponse(BaseModel):
    id: str
    entity_type: str
    entity_id: str
    action: str
    user_id: str
    timestamp: str
    changes: Dict[str, Any]