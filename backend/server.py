from fastapi import FastAPI, APIRouter, HTTPException, Depends, UploadFile, File, Form
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.staticfiles import StaticFiles
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from datetime import datetime, timezone, timedelta
from typing import Optional, List
import bcrypt
from jose import JWTError, jwt

from models import (
    UserCreate, UserLogin, UserResponse, TokenResponse,
    PropertyCreate, PropertyResponse,
    InspectionCreate, InspectionResponse, InspectionUpdate,
    RoomCreate, RoomResponse, RoomStatusUpdate,
    MediaAssetResponse,
    FindingCreate, FindingResponse, FindingUpdate,
    ExpertReviewCreate, ExpertReviewResponse,
    ReportResponse,
    AuditLogResponse,
    TenantEvidenceCreate, EvidenceFindingResponse, AISuggestion, ReviewerFinal
)
from services.storage_service import StorageService
from services.ai_service import AIService
from services.pdf_service import PDFService
from services.audit_service import AuditService

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

JWT_SECRET = os.environ.get('JWT_SECRET', 'default_secret_key')
JWT_ALGORITHM = 'HS256'
JWT_EXPIRATION_HOURS = 24

security = HTTPBearer()

# Initialize services
storage_service = StorageService()
ai_service = AIService()
pdf_service = PDFService()
audit_service = AuditService(db)

# Create the main app without a prefix
app = FastAPI(title="BedekPro API")

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Helper functions
def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')

def verify_password(password: str, hashed: str) -> bool:
    return bcrypt.checkpw(password.encode('utf-8'), hashed.encode('utf-8'))

def create_token(user_id: str, email: str, role: str) -> str:
    payload = {
        'user_id': user_id,
        'email': email,
        'role': role,
        'exp': datetime.now(timezone.utc) + timedelta(hours=JWT_EXPIRATION_HOURS)
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        token = credentials.credentials
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user = await db.users.find_one({'id': payload['user_id']}, {'_id': 0})
        if not user:
            raise HTTPException(status_code=401, detail='User not found')
        return user
    except JWTError:
        raise HTTPException(status_code=401, detail='Invalid token')

def require_role(required_roles: List[str]):
    def role_checker(user: dict = Depends(get_current_user)):
        if user['role'] not in required_roles:
            raise HTTPException(status_code=403, detail='Insufficient permissions')
        return user
    return role_checker

# Auth endpoints
@api_router.post("/auth/register", response_model=UserResponse)
async def register(user: UserCreate):
    # Check if user exists
    existing = await db.users.find_one({'email': user.email})
    if existing:
        raise HTTPException(status_code=400, detail='Email already registered')
    
    # Create user
    import uuid
    user_id = str(uuid.uuid4())
    user_doc = {
        'id': user_id,
        'email': user.email,
        'password_hash': hash_password(user.password),
        'name': user.name,
        'phone': user.phone,
        'role': user.role,
        'created_at': datetime.now(timezone.utc).isoformat()
    }
    
    await db.users.insert_one(user_doc)
    await audit_service.log('user', user_id, 'register', user_id, {'email': user.email, 'role': user.role})
    
    return UserResponse(
        id=user_id,
        email=user.email,
        name=user.name,
        phone=user.phone,
        role=user.role
    )

@api_router.post("/auth/login", response_model=TokenResponse)
async def login(credentials: UserLogin):
    user = await db.users.find_one({'email': credentials.email}, {'_id': 0})
    if not user or not verify_password(credentials.password, user['password_hash']):
        raise HTTPException(status_code=401, detail='Invalid credentials')
    
    token = create_token(user['id'], user['email'], user['role'])
    return TokenResponse(
        token=token,
        user=UserResponse(
            id=user['id'],
            email=user['email'],
            name=user['name'],
            phone=user.get('phone'),
            role=user['role']
        )
    )

@api_router.get("/auth/me", response_model=UserResponse)
async def get_me(user: dict = Depends(get_current_user)):
    return UserResponse(
        id=user['id'],
        email=user['email'],
        name=user['name'],
        phone=user.get('phone'),
        role=user['role']
    )

# Property endpoints
@api_router.post("/properties", response_model=PropertyResponse)
async def create_property(prop: PropertyCreate, user: dict = Depends(get_current_user)):
    import uuid
    prop_id = str(uuid.uuid4())
    prop_doc = {
        'id': prop_id,
        'address': prop.address,
        'apt_number': prop.apt_number,
        'tenant_id': user['id'],
        'created_at': datetime.now(timezone.utc).isoformat()
    }
    
    await db.properties.insert_one(prop_doc)
    await audit_service.log('property', prop_id, 'create', user['id'], prop_doc)
    
    return PropertyResponse(**{k: v for k, v in prop_doc.items() if k != '_id'})

# Inspection endpoints
@api_router.post("/inspections", response_model=InspectionResponse)
async def create_inspection(inspection: InspectionCreate, user: dict = Depends(get_current_user)):
    import uuid
    inspection_id = str(uuid.uuid4())
    inspection_doc = {
        'id': inspection_id,
        'property_id': inspection.property_id,
        'tenant_id': user['id'],
        'status': 'draft',
        'handover_date': inspection.handover_date,
        'created_at': datetime.now(timezone.utc).isoformat(),
        'updated_at': datetime.now(timezone.utc).isoformat()
    }
    
    await db.inspections.insert_one(inspection_doc)
    await audit_service.log('inspection', inspection_id, 'create', user['id'], inspection_doc)
    
    return InspectionResponse(**{k: v for k, v in inspection_doc.items() if k != '_id'})

@api_router.get("/inspections", response_model=List[InspectionResponse])
async def list_inspections(
    status: Optional[str] = None,
    user: dict = Depends(get_current_user)
):
    query = {}
    
    if user['role'] == 'tenant':
        query['tenant_id'] = user['id']
    elif status:
        query['status'] = status
    
    inspections = await db.inspections.find(query, {'_id': 0}).to_list(1000)
    
    # Enrich with property data
    for inspection in inspections:
        prop = await db.properties.find_one({'id': inspection['property_id']}, {'_id': 0})
        inspection['property'] = prop
    
    return [InspectionResponse(**insp) for insp in inspections]

@api_router.get("/inspections/{inspection_id}", response_model=InspectionResponse)
async def get_inspection(inspection_id: str, user: dict = Depends(get_current_user)):
    inspection = await db.inspections.find_one({'id': inspection_id}, {'_id': 0})
    if not inspection:
        raise HTTPException(status_code=404, detail='Inspection not found')
    
    # Check permissions
    if user['role'] == 'tenant' and inspection['tenant_id'] != user['id']:
        raise HTTPException(status_code=403, detail='Access denied')
    
    # Enrich with property, rooms, and findings
    prop = await db.properties.find_one({'id': inspection['property_id']}, {'_id': 0})
    inspection['property'] = prop
    
    rooms = await db.rooms.find({'inspection_id': inspection_id}, {'_id': 0}).to_list(1000)
    for room in rooms:
        media = await db.media_assets.find({'room_id': room['id']}, {'_id': 0}).to_list(1000)
        room['media'] = [MediaAssetResponse(**m) for m in media]
        
        findings = await db.findings.find({'room_id': room['id']}, {'_id': 0}).to_list(1000)
        room['findings'] = [FindingResponse(**f) for f in findings]
    
    inspection['rooms'] = [RoomResponse(**r) for r in rooms]
    
    return InspectionResponse(**inspection)

@api_router.patch("/inspections/{inspection_id}", response_model=InspectionResponse)
async def update_inspection(
    inspection_id: str,
    update: InspectionUpdate,
    user: dict = Depends(get_current_user)
):
    inspection = await db.inspections.find_one({'id': inspection_id}, {'_id': 0})
    if not inspection:
        raise HTTPException(status_code=404, detail='Inspection not found')
    
    # Validate status transitions
    valid_transitions = {
        'draft': ['submitted'],
        'submitted': ['in_review'],
        'in_review': ['needs_more_media', 'approved'],
        'needs_more_media': ['submitted'],
        'approved': ['reported']
    }
    
    if update.status:
        if update.status not in valid_transitions.get(inspection['status'], []):
            raise HTTPException(
                status_code=400,
                detail=f"Invalid status transition from {inspection['status']} to {update.status}"
            )
    
    update_data = {k: v for k, v in update.dict(exclude_unset=True).items() if v is not None}
    update_data['updated_at'] = datetime.now(timezone.utc).isoformat()
    
    await db.inspections.update_one({'id': inspection_id}, {'$set': update_data})
    await audit_service.log('inspection', inspection_id, 'update', user['id'], update_data)
    
    updated = await db.inspections.find_one({'id': inspection_id}, {'_id': 0})
    return InspectionResponse(**updated)

@api_router.get("/rooms/{room_id}", response_model=RoomResponse)
async def get_room(room_id: str, user: dict = Depends(get_current_user)):
    room = await db.rooms.find_one({'id': room_id}, {'_id': 0})
    if not room:
        raise HTTPException(status_code=404, detail='Room not found')
    
    media = await db.media_assets.find({'room_id': room_id}, {'_id': 0}).to_list(1000)
    findings = await db.findings.find({'room_id': room_id}, {'_id': 0}).to_list(1000)
    
    return RoomResponse(
        **room,
        media=[MediaAssetResponse(**m) for m in media],
        findings=[FindingResponse(**f) for f in findings]
    )


@api_router.patch("/rooms/{room_id}/status")
async def update_room_status(
    room_id: str,
    status_update: RoomStatusUpdate,
    user: dict = Depends(get_current_user)
):
    """
    Mark room as 'no_defects' or reopen it.
    
    - 'no_defects': Room is complete with zero findings
    - 'open': Room is reopened for adding findings
    
    Audit events logged for both actions.
    """
    # Validate room exists
    room = await db.rooms.find_one({'id': room_id}, {'_id': 0})
    if not room:
        raise HTTPException(status_code=404, detail='Room not found')
    
    # Validate inspection and permission
    inspection = await db.inspections.find_one({'id': room['inspection_id']}, {'_id': 0})
    if not inspection:
        raise HTTPException(status_code=404, detail='Inspection not found')
    
    if inspection['status'] != 'draft':
        raise HTTPException(status_code=403, detail='Can only update rooms in draft inspections')
    
    if user['role'] == 'tenant' and inspection['tenant_id'] != user['id']:
        raise HTTPException(status_code=403, detail='Not authorized')
    
    # Validate status value
    if status_update.status not in ['no_defects', 'open']:
        raise HTTPException(status_code=400, detail='Status must be "no_defects" or "open"')
    
    timestamp = datetime.now(timezone.utc).isoformat()
    
    # Update room status
    update_doc = {
        'status': status_update.status,
        'status_note': status_update.note,
        'status_updated_at': timestamp,
        'updated_at': timestamp
    }
    
    await db.rooms.update_one({'id': room_id}, {'$set': update_doc})
    
    # Determine audit action
    action = 'mark_no_defects' if status_update.status == 'no_defects' else 'reopen'
    await audit_service.log('room', room_id, action, user['id'], {
        'inspection_id': room['inspection_id'],
        'status': status_update.status,
        'note': status_update.note
    })
    
    logger.info(f"[ROOM:STATUS] room_id={room_id}, action={action}, user={user['id']}")
    
    return {
        'message': 'חדר עודכן בהצלחה' if status_update.status == 'no_defects' else 'חדר נפתח מחדש',
        'room_id': room_id,
        'status': status_update.status,
        'updated_at': timestamp
    }


# Media upload endpoint
@api_router.post("/media/upload", response_model=MediaAssetResponse)
async def upload_media(
    room_id: str = Form(...),
    file: UploadFile = File(...),
    user: dict = Depends(get_current_user)
):
    # Validate room
    room = await db.rooms.find_one({'id': room_id}, {'_id': 0})
    if not room:
        raise HTTPException(status_code=404, detail='Room not found')
    
    # Upload to storage
    file_url, thumbnail_url = await storage_service.upload_file(file, room_id)
    
    import uuid
    media_id = str(uuid.uuid4())
    media_doc = {
        'id': media_id,
        'room_id': room_id,
        'file_url': file_url,
        'thumbnail_url': thumbnail_url,
        'type': 'image' if file.content_type.startswith('image/') else 'video',
        'metadata': {
            'filename': file.filename,
            'content_type': file.content_type,
            'uploaded_by': user['id']
        },
        'uploaded_at': datetime.now(timezone.utc).isoformat()
    }
    
    await db.media_assets.insert_one(media_doc)
    await audit_service.log('media', media_id, 'upload', user['id'], {'room_id': room_id, 'file_url': file_url})
    
    return MediaAssetResponse(**{k: v for k, v in media_doc.items() if k != '_id'})

@api_router.post("/media/upload-evidence", response_model=MediaAssetResponse)
async def upload_evidence_media(
    inspection_id: str = Form(...),
    finding_id: Optional[str] = Form(None),
    file: UploadFile = File(...),
    user: dict = Depends(get_current_user)
):
    """
    Upload evidence media for evidence-first flow.
    
    Stages:
    1. received - File received from client
    2. stored - File persisted to storage  
    3. media_created - Media record created in DB
    4. linked - (Optional) Linked to finding if finding_id provided
    
    Returns full response with checksum for verification.
    Non-200 on any failure.
    """
    import uuid
    
    media_id = str(uuid.uuid4())
    timestamp = datetime.now(timezone.utc).isoformat()
    
    # Stage 1: Validate request
    logger.info(f"[EVIDENCE:STAGE1:RECEIVED] media_id={media_id}, inspection_id={inspection_id}, "
                f"filename={file.filename}, content_type={file.content_type}, user={user['id']}")
    
    if not file.filename:
        logger.error("[EVIDENCE:STAGE1:ERROR] No filename provided")
        raise HTTPException(status_code=400, detail='No file provided')
    
    # Validate inspection
    inspection = await db.inspections.find_one({'id': inspection_id}, {'_id': 0})
    if not inspection:
        logger.error(f"[EVIDENCE:STAGE1:ERROR] Inspection not found: {inspection_id}")
        raise HTTPException(status_code=404, detail='Inspection not found')
    
    # Check permission
    if user['role'] == 'tenant' and inspection['tenant_id'] != user['id']:
        logger.error(f"[EVIDENCE:STAGE1:ERROR] User {user['id']} not authorized for inspection {inspection_id}")
        raise HTTPException(status_code=403, detail='Not authorized')
    
    logger.info("[EVIDENCE:STAGE1:VALIDATED] inspection found, user authorized")
    
    # Stage 2: Upload to storage with checksum
    try:
        upload_result = await storage_service.upload_file_with_details(file, f"evidence_{inspection_id}")
        logger.info(f"[EVIDENCE:STAGE2:STORED] media_id={media_id}, "
                    f"file_url={upload_result.file_url}, checksum={upload_result.checksum}")
    except Exception as e:
        logger.error(f"[EVIDENCE:STAGE2:ERROR] Failed to store file: {str(e)}")
        raise HTTPException(status_code=500, detail=f'Failed to store file: {str(e)}')
    
    # Stage 3: Create media record in DB
    media_type = 'image' if file.content_type and file.content_type.startswith('image/') else 'video'
    media_doc = {
        'id': media_id,
        'inspection_id': inspection_id,
        'room_id': None,  # Not tied to room yet in evidence-first flow
        'finding_id': finding_id,  # Optional linkage
        'file_url': upload_result.file_url,
        'thumbnail_url': upload_result.thumbnail_url,
        'type': media_type,
        'checksum': upload_result.checksum,
        'is_evidence': True,
        'metadata': {
            'filename': file.filename,
            'content_type': file.content_type,
            'uploaded_by': user['id'],
            'file_size': upload_result.file_size,
            'stored_filename': upload_result.stored_filename
        },
        'uploaded_at': timestamp,
        'created_at': timestamp
    }
    
    try:
        await db.media_assets.insert_one(media_doc)
        logger.info(f"[EVIDENCE:STAGE3:MEDIA_CREATED] media_id={media_id}")
    except Exception as e:
        logger.error(f"[EVIDENCE:STAGE3:ERROR] Failed to create media record: {str(e)}")
        raise HTTPException(status_code=500, detail=f'Failed to create media record: {str(e)}')
    
    # Stage 4: Link to finding if provided
    if finding_id:
        try:
            # Add media reference to finding
            result = await db.findings.update_one(
                {'id': finding_id},
                {'$addToSet': {'evidence_ids': media_id}}
            )
            if result.modified_count > 0:
                logger.info(f"[EVIDENCE:STAGE4:LINKED] media_id={media_id}, finding_id={finding_id}")
            else:
                logger.warning(f"[EVIDENCE:STAGE4:NOT_LINKED] Finding not found or already linked: {finding_id}")
        except Exception as e:
            logger.warning(f"[EVIDENCE:STAGE4:LINK_ERROR] {str(e)} - continuing anyway")
    
    # Log audit
    await audit_service.log('media', media_id, 'upload_evidence', user['id'], {
        'inspection_id': inspection_id,
        'finding_id': finding_id,
        'checksum': upload_result.checksum
    })
    
    logger.info(f"[EVIDENCE:COMPLETE] media_id={media_id}, checksum={upload_result.checksum}")
    
    # Return response (exclude MongoDB _id)
    response_doc = {k: v for k, v in media_doc.items() if k != '_id'}
    return MediaAssetResponse(**response_doc)

# AI analysis endpoint
@api_router.post("/inspections/{inspection_id}/analyze")
async def analyze_inspection(
    inspection_id: str,
    user: dict = Depends(get_current_user)
):
    inspection = await db.inspections.find_one({'id': inspection_id}, {'_id': 0})
    if not inspection:
        raise HTTPException(status_code=404, detail='Inspection not found')
    
    # Get all rooms with media
    rooms = await db.rooms.find({'inspection_id': inspection_id}, {'_id': 0}).to_list(1000)
    
    findings_created = 0
    for room in rooms:
        media = await db.media_assets.find({'room_id': room['id']}, {'_id': 0}).to_list(1000)
        if not media:
            continue
        
        # Analyze media with AI
        ai_findings = await ai_service.analyze_room(room, media)
        
        # Store findings
        for finding_data in ai_findings:
            import uuid
            finding_id = str(uuid.uuid4())
            finding_doc = {
                'id': finding_id,
                'room_id': room['id'],
                'category': finding_data['category'],
                'description': finding_data['description'],
                'severity': finding_data['severity'],
                'confidence': finding_data['confidence'],
                'ai_generated': True,
                'status': 'pending_review',
                'created_at': datetime.now(timezone.utc).isoformat()
            }
            
            await db.findings.insert_one(finding_doc)
            
            # Store AI assessment
            assessment_id = str(uuid.uuid4())
            assessment_doc = {
                'id': assessment_id,
                'finding_id': finding_id,
                'raw_response': finding_data.get('raw_response', ''),
                'confidence_score': finding_data['confidence'],
                'model_used': 'claude-sonnet-4-5-20250929',
                'created_at': datetime.now(timezone.utc).isoformat()
            }
            await db.ai_assessments.insert_one(assessment_doc)
            findings_created += 1
    
    await audit_service.log('inspection', inspection_id, 'ai_analysis', user['id'], {'findings_created': findings_created})
    
    return {'message': f'Analysis complete. {findings_created} findings generated.', 'findings_count': findings_created}

# Finding endpoints
@api_router.get("/findings/{finding_id}", response_model=FindingResponse)
async def get_finding(finding_id: str, user: dict = Depends(get_current_user)):
    finding = await db.findings.find_one({'id': finding_id}, {'_id': 0})
    if not finding:
        raise HTTPException(status_code=404, detail='Finding not found')
    return FindingResponse(**finding)

@api_router.patch("/findings/{finding_id}", response_model=FindingResponse)
async def update_finding(
    finding_id: str,
    update: FindingUpdate,
    user: dict = Depends(require_role(['reviewer', 'admin']))
):
    finding = await db.findings.find_one({'id': finding_id}, {'_id': 0})
    if not finding:
        raise HTTPException(status_code=404, detail='Finding not found')
    
    update_data = {k: v for k, v in update.dict(exclude_unset=True).items() if v is not None}
    update_data['updated_at'] = datetime.now(timezone.utc).isoformat()
    
    await db.findings.update_one({'id': finding_id}, {'$set': update_data})
    await audit_service.log('finding', finding_id, 'update', user['id'], update_data)
    
    updated = await db.findings.find_one({'id': finding_id}, {'_id': 0})
    return FindingResponse(**updated)

# Room endpoints
@api_router.post("/rooms", response_model=RoomResponse)
async def create_room(
    room: RoomCreate,
    user: dict = Depends(get_current_user)
):
    import uuid
    
    # Verify inspection exists and user has permission
    inspection = await db.inspections.find_one({'id': room.inspection_id}, {'_id': 0})
    if not inspection:
        raise HTTPException(status_code=404, detail='Inspection not found')
    
    # Only allow tenant who owns the inspection to add rooms (during draft)
    if inspection['status'] != 'draft':
        raise HTTPException(status_code=403, detail='Can only add rooms to draft inspections')
    
    if user['role'] == 'tenant' and inspection['tenant_id'] != user['id']:
        raise HTTPException(status_code=403, detail='Not authorized to add rooms to this inspection')
    
    timestamp = datetime.now(timezone.utc).isoformat()
    room_id = str(uuid.uuid4())
    room_doc = {
        'id': room_id,
        'inspection_id': room.inspection_id,
        'room_type': room.room_type,
        'name': room.name,
        'min_media_count': room.min_media_count or 0,  # No minimum enforced
        'status': 'open',  # Default: room is open for findings
        'status_note': None,
        'status_updated_at': None,
        'created_at': timestamp,
        'updated_at': timestamp
    }
    
    await db.rooms.insert_one(room_doc)
    await audit_service.log('room', room_id, 'create', user['id'], {'inspection_id': room.inspection_id, 'name': room.name})
    
    return RoomResponse(**{k: v for k, v in room_doc.items() if k != '_id'})

@api_router.post("/findings", response_model=FindingResponse)
async def create_finding(
    finding: FindingCreate,
    user: dict = Depends(get_current_user)
):
    import uuid
    
    # Verify room exists and user has permission
    room = await db.rooms.find_one({'id': finding.room_id}, {'_id': 0})
    if not room:
        raise HTTPException(status_code=404, detail='Room not found')
    
    # Check if room is marked as 'no_defects' - cannot add findings
    if room.get('status') == 'no_defects':
        raise HTTPException(
            status_code=403, 
            detail='חדר זה סומן כ"אין ליקויים". יש לפתוח אותו מחדש כדי להוסיף ממצאים.'
        )
    
    # Get inspection to check ownership
    inspection = await db.inspections.find_one({'id': room['inspection_id']}, {'_id': 0})
    if not inspection:
        raise HTTPException(status_code=404, detail='Inspection not found')
    
    # Only allow tenant who owns the inspection to add findings (during draft)
    if inspection['status'] != 'draft':
        raise HTTPException(status_code=403, detail='Can only add findings to draft inspections')
    
    if user['role'] == 'tenant' and inspection['tenant_id'] != user['id']:
        raise HTTPException(status_code=403, detail='Not authorized to add findings to this inspection')
    
    finding_id = str(uuid.uuid4())
    finding_doc = {
        'id': finding_id,
        'room_id': finding.room_id,
        'category': finding.category,
        'description': finding.description,
        'severity': finding.severity,
        'confidence': finding.confidence or 'high',
        'status': 'pending_review',
        'ai_generated': finding.ai_generated or False,
        'created_at': datetime.now(timezone.utc).isoformat(),
        'updated_at': datetime.now(timezone.utc).isoformat()
    }
    
    await db.findings.insert_one(finding_doc)
    await audit_service.log('finding', finding_id, 'create', user['id'], {'room_id': finding.room_id, 'category': finding.category})
    
    return FindingResponse(**{k: v for k, v in finding_doc.items() if k != '_id'})

@api_router.delete("/findings/{finding_id}")
async def delete_finding(
    finding_id: str,
    user: dict = Depends(get_current_user)
):
    finding = await db.findings.find_one({'id': finding_id}, {'_id': 0})
    if not finding:
        raise HTTPException(status_code=404, detail='Finding not found')
    
    # Get room and inspection to check permissions
    room = await db.rooms.find_one({'id': finding['room_id']}, {'_id': 0})
    if not room:
        raise HTTPException(status_code=404, detail='Room not found')
    
    inspection = await db.inspections.find_one({'id': room['inspection_id']}, {'_id': 0})
    if not inspection:
        raise HTTPException(status_code=404, detail='Inspection not found')
    
    # Only allow deletion during draft status by owner or admin
    if inspection['status'] != 'draft':
        raise HTTPException(status_code=403, detail='Can only delete findings from draft inspections')
    
    if user['role'] == 'tenant' and inspection['tenant_id'] != user['id']:
        raise HTTPException(status_code=403, detail='Not authorized to delete this finding')
    
    # Don't allow deleting AI-generated findings
    if finding.get('ai_generated'):
        raise HTTPException(status_code=403, detail='Cannot delete AI-generated findings')
    
    await db.findings.delete_one({'id': finding_id})
    await audit_service.log('finding', finding_id, 'delete', user['id'], {})
    
    return {'message': 'Finding deleted successfully'}

# NEW: Evidence-first tenant finding endpoint
@api_router.post("/evidence-findings", response_model=EvidenceFindingResponse)
async def create_evidence_finding(
    evidence: TenantEvidenceCreate,
    user: dict = Depends(get_current_user)
):
    """
    Create a finding with evidence-first approach.
    Tenant provides: photos + optional note + simple impact level.
    AI will enrich with professional classifications.
    
    Requirements:
    - Minimum 1 photo (evidence_ids must have at least 1 item)
    - Room must be 'open' (not 'no_defects')
    """
    import uuid
    
    # Validate minimum 1 photo
    if not evidence.evidence_ids or len(evidence.evidence_ids) < 1:
        raise HTTPException(
            status_code=400, 
            detail='נדרשת לפחות תמונה אחת לממצא'  # At least 1 photo required
        )
    
    # Verify inspection exists and user has permission
    inspection = await db.inspections.find_one({'id': evidence.inspection_id}, {'_id': 0})
    if not inspection:
        raise HTTPException(status_code=404, detail='Inspection not found')
    
    if inspection['status'] != 'draft':
        raise HTTPException(status_code=403, detail='Can only add findings to draft inspections')
    
    if user['role'] == 'tenant' and inspection['tenant_id'] != user['id']:
        raise HTTPException(status_code=403, detail='Not authorized')
    
    # If room_id provided, verify it exists and is open
    if evidence.room_id:
        room = await db.rooms.find_one({'id': evidence.room_id}, {'_id': 0})
        if not room:
            raise HTTPException(status_code=404, detail='Room not found')
        
        # Check if room is marked as 'no_defects'
        if room.get('status') == 'no_defects':
            raise HTTPException(
                status_code=403, 
                detail='חדר זה סומן כ"אין ליקויים". יש לפתוח אותו מחדש כדי להוסיף ממצאים.'
            )
    
    finding_id = str(uuid.uuid4())
    
    # Create initial AI suggestions placeholder (will be filled by background job)
    ai_suggestions = {
        'suggested_room': evidence.room_guess,
        'suggested_category': evidence.category_guess,
        'suggested_severity': 'medium' if evidence.tenant_impact == 'medium' else ('high' if evidence.tenant_impact == 'high' or evidence.is_safety_concern else 'low'),
        'suggested_description': evidence.tenant_note,
        'standard_refs': [],
        'clause_refs': [],
        'confidence': 'low',
        'requires_reviewer': True
    }
    
    finding_doc = {
        'id': finding_id,
        'inspection_id': evidence.inspection_id,
        'room_id': evidence.room_id,
        'room_guess': evidence.room_guess,
        'category_guess': evidence.category_guess,
        'tenant_note': evidence.tenant_note,
        'tenant_impact': evidence.tenant_impact,
        'is_safety_concern': evidence.is_safety_concern,
        'evidence_ids': evidence.evidence_ids,
        'ai_suggestions': ai_suggestions,
        'reviewer_final': None,
        'status': 'pending_review',  # Will change to 'processing' when AI runs
        'created_at': datetime.now(timezone.utc).isoformat(),
        'updated_at': datetime.now(timezone.utc).isoformat()
    }
    
    await db.evidence_findings.insert_one(finding_doc)
    
    # Link evidence media to this finding
    if evidence.evidence_ids:
        await db.media_assets.update_many(
            {'id': {'$in': evidence.evidence_ids}},
            {'$set': {'finding_id': finding_id}}
        )
        logger.info(f"[EVIDENCE_FINDING] Linked {len(evidence.evidence_ids)} media to finding {finding_id}")
    
    await audit_service.log('evidence_finding', finding_id, 'create', user['id'], {
        'inspection_id': evidence.inspection_id,
        'room_guess': evidence.room_guess,
        'evidence_count': len(evidence.evidence_ids)
    })
    
    # Fetch evidence media
    evidence_media = []
    if evidence.evidence_ids:
        for eid in evidence.evidence_ids:
            media = await db.media_assets.find_one({'id': eid}, {'_id': 0})
            if media:
                evidence_media.append(MediaAssetResponse(**media))
    
    response_data = {k: v for k, v in finding_doc.items() if k != '_id'}
    response_data['evidence'] = evidence_media
    response_data['ai_suggestions'] = AISuggestion(**ai_suggestions) if ai_suggestions else None
    
    return EvidenceFindingResponse(**response_data)

@api_router.get("/inspections/{inspection_id}/evidence-findings")
async def get_evidence_findings(
    inspection_id: str,
    user: dict = Depends(get_current_user)
):
    """Get all evidence-based findings for an inspection"""
    inspection = await db.inspections.find_one({'id': inspection_id}, {'_id': 0})
    if not inspection:
        raise HTTPException(status_code=404, detail='Inspection not found')
    
    # Check permission
    if user['role'] == 'tenant' and inspection['tenant_id'] != user['id']:
        raise HTTPException(status_code=403, detail='Not authorized')
    
    findings = await db.evidence_findings.find({'inspection_id': inspection_id}, {'_id': 0}).to_list(100)
    
    # Enrich with evidence media
    result = []
    for f in findings:
        evidence_media = []
        for eid in f.get('evidence_ids', []):
            media = await db.media_assets.find_one({'id': eid}, {'_id': 0})
            if media:
                evidence_media.append(media)
        f['evidence'] = evidence_media
        result.append(f)
    
    return result


@api_router.get("/inspections/{inspection_id}/pending-evidence")
async def get_pending_evidence(
    inspection_id: str,
    user: dict = Depends(get_current_user)
):
    """
    Get uploaded evidence media not yet linked to a finding.
    Used by frontend to restore state after page refresh.
    """
    inspection = await db.inspections.find_one({'id': inspection_id}, {'_id': 0})
    if not inspection:
        raise HTTPException(status_code=404, detail='Inspection not found')
    
    # Check permission
    if user['role'] == 'tenant' and inspection['tenant_id'] != user['id']:
        raise HTTPException(status_code=403, detail='Not authorized')
    
    # Find evidence media for this inspection that isn't linked to a finding
    pending_media = await db.media_assets.find({
        'inspection_id': inspection_id,
        'is_evidence': True,
        '$or': [
            {'finding_id': None},
            {'finding_id': {'$exists': False}}
        ]
    }, {'_id': 0}).to_list(100)
    
    logger.info(f"[EVIDENCE:PENDING] inspection_id={inspection_id}, count={len(pending_media)}")
    
    return pending_media


@api_router.patch("/evidence-findings/{finding_id}/reviewer")
async def update_evidence_finding_reviewer(
    finding_id: str,
    reviewer_data: ReviewerFinal,
    user: dict = Depends(require_role(['reviewer', 'admin']))
):
    """Reviewer finalizes the professional fields"""
    finding = await db.evidence_findings.find_one({'id': finding_id}, {'_id': 0})
    if not finding:
        raise HTTPException(status_code=404, detail='Finding not found')
    
    reviewer_final = {
        'final_category': reviewer_data.final_category,
        'final_severity': reviewer_data.final_severity,
        'final_description': reviewer_data.final_description,
        'final_standard_refs': reviewer_data.final_standard_refs,
        'final_clause_refs': reviewer_data.final_clause_refs,
        'legal_notes': reviewer_data.legal_notes,
        'approved_by': user['id'],
        'approved_at': datetime.now(timezone.utc).isoformat()
    }
    
    await db.evidence_findings.update_one(
        {'id': finding_id},
        {'$set': {
            'reviewer_final': reviewer_final,
            'status': 'approved',
            'updated_at': datetime.now(timezone.utc).isoformat()
        }}
    )
    
    await audit_service.log('evidence_finding', finding_id, 'reviewer_approve', user['id'], reviewer_final)
    
    return {'message': 'Finding approved', 'finding_id': finding_id}

@api_router.post("/reviews", response_model=ExpertReviewResponse)
async def create_review(
    review: ExpertReviewCreate,
    user: dict = Depends(require_role(['reviewer', 'admin']))
):
    import uuid
    review_id = str(uuid.uuid4())
    review_doc = {
        'id': review_id,
        'finding_id': review.finding_id,
        'reviewer_id': user['id'],
        'status': review.status,
        'comments': review.comments,
        'reviewed_at': datetime.now(timezone.utc).isoformat()
    }
    
    await db.expert_reviews.insert_one(review_doc)
    
    # Update finding status
    await db.findings.update_one(
        {'id': review.finding_id},
        {'$set': {'status': review.status, 'updated_at': datetime.now(timezone.utc).isoformat()}}
    )
    
    await audit_service.log('review', review_id, 'create', user['id'], review_doc)
    
    return ExpertReviewResponse(**{k: v for k, v in review_doc.items() if k != '_id'})

# Report generation
@api_router.post("/reports/generate/{inspection_id}", response_model=ReportResponse)
async def generate_report(
    inspection_id: str,
    user: dict = Depends(require_role(['reviewer', 'admin']))
):
    inspection = await db.inspections.find_one({'id': inspection_id}, {'_id': 0})
    if not inspection:
        raise HTTPException(status_code=404, detail='Inspection not found')
    
    # Generate PDF
    pdf_url = await pdf_service.generate_inspection_report(db, inspection_id)
    
    import uuid
    report_id = str(uuid.uuid4())
    report_doc = {
        'id': report_id,
        'inspection_id': inspection_id,
        'pdf_url': pdf_url,
        'generated_by': user['id'],
        'generated_at': datetime.now(timezone.utc).isoformat()
    }
    
    await db.reports.insert_one(report_doc)
    await audit_service.log('report', report_id, 'generate', user['id'], {'inspection_id': inspection_id})
    
    # Update inspection status
    await db.inspections.update_one(
        {'id': inspection_id},
        {'$set': {'status': 'reported', 'updated_at': datetime.now(timezone.utc).isoformat()}}
    )
    
    return ReportResponse(**{k: v for k, v in report_doc.items() if k != '_id'})

# Audit logs
@api_router.get("/audit-logs/{entity_type}/{entity_id}", response_model=List[AuditLogResponse])
async def get_audit_logs(
    entity_type: str,
    entity_id: str,
    user: dict = Depends(require_role(['reviewer', 'admin']))
):
    logs = await db.audit_logs.find(
        {'entity_type': entity_type, 'entity_id': entity_id},
        {'_id': 0}
    ).sort('timestamp', -1).to_list(1000)
    
    return [AuditLogResponse(**log) for log in logs]

# Admin endpoints
@api_router.get("/admin/users", response_model=List[UserResponse])
async def list_users(user: dict = Depends(require_role(['admin']))):
    users = await db.users.find({}, {'_id': 0, 'password_hash': 0}).to_list(1000)
    return [UserResponse(**u) for u in users]

# Include the router in the main app
app.include_router(api_router)

# Mount static files for uploads directory under /api/uploads for proper routing through ingress
uploads_dir = Path(__file__).parent / 'uploads'
uploads_dir.mkdir(exist_ok=True)
app.mount("/api/uploads", StaticFiles(directory=str(uploads_dir)), name="uploads")

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=['*'],
    allow_headers=['*'],
)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event('shutdown')
async def shutdown_db_client():
    client.close()