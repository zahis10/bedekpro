import os
import logging
from datetime import datetime, timezone
from typing import Dict, Any
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import cm
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak
from reportlab.lib import colors
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from bidi.algorithm import get_display
import arabic_reshaper

logger = logging.getLogger(__name__)

class PDFService:
    def __init__(self):
        self.output_dir = '/app/backend/reports'
        os.makedirs(self.output_dir, exist_ok=True)
    
    async def generate_inspection_report(self, db, inspection_id: str) -> str:
        """Generate PDF report for inspection"""
        try:
            # Fetch inspection data
            inspection = await db.inspections.find_one({'id': inspection_id}, {'_id': 0})
            if not inspection:
                raise ValueError('Inspection not found')
            
            property_data = await db.properties.find_one({'id': inspection['property_id']}, {'_id': 0})
            rooms = await db.rooms.find({'inspection_id': inspection_id}, {'_id': 0}).to_list(1000)
            
            # Prepare filename
            filename = f"inspection_{inspection_id}.pdf"
            filepath = os.path.join(self.output_dir, filename)
            
            # Create PDF
            doc = SimpleDocTemplate(filepath, pagesize=A4, rightMargin=2*cm, leftMargin=2*cm)
            
            # Build content
            story = []
            styles = getSampleStyleSheet()
            
            # Title
            title = Paragraph("<b>BedekPro - Inspection Report</b>", styles['Title'])
            story.append(title)
            story.append(Spacer(1, 0.5*cm))
            
            # Company name
            company = Paragraph("צ.ע בניה ויזמות", styles['Heading2'])
            story.append(company)
            story.append(Spacer(1, 0.5*cm))
            
            # Property details
            story.append(Paragraph("<b>Property Details</b>", styles['Heading3']))
            property_table = Table([
                ['Address:', property_data['address']],
                ['Apartment:', property_data['apt_number']],
                ['Handover Date:', inspection['handover_date']],
                ['Inspection Status:', inspection['status']]
            ])
            property_table.setStyle(TableStyle([
                ('BACKGROUND', (0, 0), (0, -1), colors.lightgrey),
                ('GRID', (0, 0), (-1, -1), 0.5, colors.grey)
            ]))
            story.append(property_table)
            story.append(Spacer(1, 0.5*cm))
            
            # Disclaimer
            disclaimer = Paragraph(
                "<i>כלי זה מספק תיעוד וניתוח ראשוני בסיוע AI. אימות מקצועי סופי מבוצע על-ידי מומחה אנושי.</i>",
                styles['Normal']
            )
            story.append(disclaimer)
            story.append(Spacer(1, 0.5*cm))
            
            # Findings by room
            story.append(Paragraph("<b>Findings Summary</b>", styles['Heading3']))
            
            for room in rooms:
                findings = await db.findings.find({'room_id': room['id']}, {'_id': 0}).to_list(1000)
                if not findings:
                    continue
                
                story.append(Paragraph(f"<b>{room['name']}</b>", styles['Heading4']))
                
                for finding in findings:
                    finding_text = f"""
                    <b>Category:</b> {finding['category']}<br/>
                    <b>Severity:</b> {finding['severity']}<br/>
                    <b>Confidence:</b> {finding['confidence']}<br/>
                    <b>Description:</b> {finding['description']}<br/>
                    <b>Status:</b> {finding['status']}
                    """
                    story.append(Paragraph(finding_text, styles['Normal']))
                    story.append(Spacer(1, 0.3*cm))
            
            # Build PDF
            doc.build(story)
            
            return f"/reports/{filename}"
        
        except Exception as e:
            logger.error(f'PDF generation error: {str(e)}')
            raise