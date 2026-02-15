import os
import io
import uuid
import hashlib
from typing import Tuple, Dict, Any
from dataclasses import dataclass
from fastapi import UploadFile
from PIL import Image
import logging

logger = logging.getLogger(__name__)


@dataclass
class UploadResult:
    """Result of a file upload operation"""
    file_url: str
    thumbnail_url: str
    checksum: str
    file_size: int
    stored_filename: str


class StorageService:
    def __init__(self):
        self.use_local = True  # For MVP, use local storage
        self.local_dir = '/app/backend/uploads'
        os.makedirs(self.local_dir, exist_ok=True)
        
        # For AWS S3 (future)
        self.aws_access_key = os.environ.get('AWS_ACCESS_KEY_ID')
        self.aws_secret_key = os.environ.get('AWS_SECRET_ACCESS_KEY')
        self.bucket_name = os.environ.get('AWS_S3_BUCKET')
        self.region = os.environ.get('AWS_REGION', 'us-east-1')
    
    def _compute_checksum(self, content: bytes) -> str:
        """Compute MD5 checksum of file content"""
        return hashlib.md5(content).hexdigest()
    
    async def upload_file(self, file: UploadFile, context_id: str) -> Tuple[str, str]:
        """
        Legacy method - Upload file and return (file_url, thumbnail_url)
        Kept for backward compatibility
        """
        result = await self.upload_file_with_details(file, context_id)
        return result.file_url, result.thumbnail_url
    
    async def upload_file_with_details(self, file: UploadFile, context_id: str) -> UploadResult:
        """
        Upload file and return full details including checksum
        
        Args:
            file: The uploaded file
            context_id: Context identifier (room_id, inspection_id, etc.)
            
        Returns:
            UploadResult with file_url, thumbnail_url, checksum, file_size
        """
        try:
            # Stage 1: Read file content
            logger.info(f"[UPLOAD:STAGE1:RECEIVED] context={context_id}, filename={file.filename}, content_type={file.content_type}")
            content = await file.read()
            file_size = len(content)
            
            if file_size == 0:
                logger.error(f"[UPLOAD:STAGE1:ERROR] Empty file received: {file.filename}")
                raise ValueError("Empty file received")
            
            # Stage 2: Compute checksum
            checksum = self._compute_checksum(content)
            logger.info(f"[UPLOAD:STAGE2:CHECKSUM] checksum={checksum}, size={file_size}")
            
            # Generate unique filename
            file_ext = file.filename.split('.')[-1] if '.' in file.filename else 'jpg'
            unique_name = f"{uuid.uuid4()}.{file_ext}"
            
            if self.use_local:
                # Stage 3: Write file to disk
                file_path = os.path.join(self.local_dir, unique_name)
                with open(file_path, 'wb') as f:
                    f.write(content)
                logger.info(f"[UPLOAD:STAGE3:STORED] path={file_path}")
                
                # Stage 4: Create thumbnail for images
                thumbnail_name = f"thumb_{unique_name}"
                thumbnail_path = os.path.join(self.local_dir, thumbnail_name)
                
                if file.content_type and file.content_type.startswith('image/'):
                    try:
                        img = Image.open(io.BytesIO(content))
                        img.thumbnail((300, 300))
                        img.save(thumbnail_path)
                        logger.info(f"[UPLOAD:STAGE4:THUMBNAIL] path={thumbnail_path}")
                    except Exception as thumb_err:
                        logger.warning(f"[UPLOAD:STAGE4:THUMBNAIL_FAILED] error={thumb_err}, using original")
                        thumbnail_name = unique_name
                else:
                    # For videos, use same file as thumbnail for now
                    thumbnail_name = unique_name
                
                # Return local URLs with /api prefix for proper routing through ingress
                file_url = f"/api/uploads/{unique_name}"
                thumbnail_url = f"/api/uploads/{thumbnail_name}"
                
                logger.info(f"[UPLOAD:COMPLETE] file_url={file_url}, thumbnail_url={thumbnail_url}, checksum={checksum}")
                
                return UploadResult(
                    file_url=file_url,
                    thumbnail_url=thumbnail_url,
                    checksum=checksum,
                    file_size=file_size,
                    stored_filename=unique_name
                )
            else:
                # AWS S3 upload (future implementation)
                raise NotImplementedError('S3 upload not yet implemented')
        
        except Exception as e:
            logger.error(f'[UPLOAD:ERROR] stage=unknown, error={str(e)}')
            raise