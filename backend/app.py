from flask import Flask, request, jsonify
from flask_cors import CORS
import os
from werkzeug.utils import secure_filename
import PyPDF2
import re

app = Flask(__name__)
CORS(app)  # Allow React frontend (localhost:5173) to call this backend

# Folder to save uploaded PDFs
UPLOAD_FOLDER = 'uploads'
ALLOWED_EXTENSIONS = {'pdf'}

app.config['UPLOAD_FOLDER'] = UPLOAD_FOLDER

# Create uploads folder if it doesn't exist
if not os.path.exists(UPLOAD_FOLDER):
    os.makedirs(UPLOAD_FOLDER)

def allowed_file(filename):
    return '.' in filename and \
           filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

# Route 1: Upload PDF and extract basic info
@app.route('/upload-service-pdf', methods=['POST'])
def upload_service_pdf():
    if 'file' not in request.files:
        return jsonify({'error': 'No file part in request'}), 400

    file = request.files['file']

    if file.filename == '':
        return jsonify({'error': 'No file selected'}), 400

    if file and allowed_file(file.filename):
        filename = secure_filename(file.filename)
        file_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
        file.save(file_path)

        # Extract text from PDF
        extracted_text = ""
        try:
            with open(file_path, 'rb') as f:
                reader = PyPDF2.PdfReader(f)
                for page in reader.pages:
                    page_text = page.extract_text()
                    if page_text:
                        extracted_text += page_text + "\n"
        except Exception as e:
            return jsonify({'error': f'Failed to read PDF: {str(e)}'}), 500

        # Simple regex-based extraction (you can improve this later)
        service_date = "Not found"
        mileage = "Not found"
        next_due = "Not found"

        # Look for service date
        date_match = re.search(r'(service date|date of service|serviced on)[:\s]*([\d\-/A-Za-z\s]+)', extracted_text, re.IGNORECASE)
        if date_match:
            service_date = date_match.group(2).strip()

        # Look for mileage / odometer
        mileage_match = re.search(r'(mileage|odometer|km driven)[:\s]*([\d,]+)', extracted_text, re.IGNORECASE)
        if mileage_match:
            mileage = mileage_match.group(2).strip() + " km"

        # Look for next due / next service
        due_match = re.search(r'(next service|due date|next due|recommended at)[:\s]*([\d\-/A-Za-z\s]+(?:or\s*[\d,]+\s*km)?)', extracted_text, re.IGNORECASE)
        if due_match:
            next_due = due_match.group(2).strip()

        return jsonify({
            'filename': filename,
            'extracted': {
                'service_date': service_date,
                'mileage': mileage,
                'next_due': next_due
            }
        }), 200

    return jsonify({'error': 'File type not allowed (only PDF)'}), 400

# Route 2: Delete uploaded PDF
@app.route('/delete-pdf', methods=['POST'])
def delete_pdf():
    data = request.get_json()
    if not data or 'filename' not in data:
        return jsonify({'error': 'Filename required'}), 400

    filename = data['filename']
    file_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)

    if os.path.exists(file_path):
        os.remove(file_path)
        return jsonify({'message': f'File {filename} deleted successfully'}), 200
    else:
        return jsonify({'error': 'File not found'}), 404

# Health check route (optional – just to test backend is alive)
@app.route('/', methods=['GET'])
def home():
    return jsonify({
        'status': 'Backend is running',
        'upload_endpoint': '/upload-service-pdf',
        'delete_endpoint': '/delete-pdf'
    })

if __name__ == '__main__':
    app.run(debug=True, port=5000, host='0.0.0.0')