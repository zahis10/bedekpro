import os
import io
import uuid
from typing import Tuple
from fastapi import UploadFile
from PIL import Image
import logging

logger = logging.getLogger(__name__)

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
    
    async def upload_file(self, file: UploadFile, room_id: str) -> Tuple[str, str]:
        """Upload file and return (file_url, thumbnail_url)"""
        try:
            # Read file content
            content = await file.read()
            
            # Generate unique filename
            file_ext = file.filename.split('.')[-1] if '.' in file.filename else 'jpg'
            unique_name = f"{uuid.uuid4()}.{file_ext}"
            
            if self.use_local:
                # Local storage
                file_path = os.path.join(self.local_dir, unique_name)
                with open(file_path, 'wb') as f:
                    f.write(content)
                
                # Create thumbnail for images
                thumbnail_name = f"thumb_{unique_name}"
                thumbnail_path = os.path.join(self.local_dir, thumbnail_name)
                
                if file.content_type.startswith('image/'):
                    img = Image.open(io.BytesIO(content))
                    img.thumbnail((300, 300))
                    img.save(thumbnail_path)
                else:
                    # For videos, use same file as thumbnail for now
                    thumbnail_path = file_path
                    thumbnail_name = unique_name
                
                # Return local URLs
                file_url = f"/uploads/{unique_name}"
                thumbnail_url = f"/uploads/{thumbnail_name}"
                
                return file_url, thumbnail_url
            else:
                # AWS S3 upload (future implementation)
                # boto3 S3 upload code here
                raise NotImplementedError('S3 upload not yet implemented')
        
        except Exception as e:
            logger.error(f'Error uploading file: {str(e)}')
            raise