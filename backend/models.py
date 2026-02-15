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
    min_media_count: Optional[int] = 3

class MediaAssetResponse(BaseModel):
    id: str
    room_id: str
    file_url: str
    thumbnail_url: str
    type: str
    metadata: Dict[str, Any]
    uploaded_at: str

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