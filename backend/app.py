from flask import Flask, request, jsonify
from flask_cors import CORS
import os
from werkzeug.utils import secure_filename
import PyPDF2
import re

app = Flask(__name__)
CORS(app)

UPLOAD_FOLDER = 'uploads'
os.makedirs(UPLOAD_FOLDER, exist_ok=True)

def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in {'pdf'}

@app.route('/upload-service-pdf', methods=['POST'])
def upload_service_pdf():
    if 'file' not in request.files:
        return jsonify({'error': 'No file part'}), 400
    file = request.files['file']
    if file.filename == '':
        return jsonify({'error': 'No selected file'}), 400
    if file and allowed_file(file.filename):
        filename = secure_filename(file.filename)
        file_path = os.path.join(UPLOAD_FOLDER, filename)
        file.save(file_path)

        text = ""
        with open(file_path, 'rb') as f:
            reader = PyPDF2.PdfReader(f)
            for page in reader.pages:
                text += page.extract_text() + "\n"

        service_date = "Not found"
        mileage = "Not found"
        next_due = "Not found"

        date_match = re.search(r'(service date|date of service)[:\s]*([\d\-/A-Za-z\s]+)', text, re.IGNORECASE)
        if date_match: service_date = date_match.group(2).strip()

        mileage_match = re.search(r'(mileage|odometer|km)[:\s]*([\d,]+)', text, re.IGNORECASE)
        if mileage_match: mileage = mileage_match.group(2).strip() + " km"

        due_match = re.search(r'(next service due|due date|next due)[:\s]*([\d\-/A-Za-z\s]+(?:or\s*[\d,]+\s*km)?)', text, re.IGNORECASE)
        if due_match: next_due = due_match.group(2).strip()

        return jsonify({
            'filename': filename,
            'extracted': {
                'service_date': service_date,
                'mileage': mileage,
                'next_due': next_due
            }
        }), 200
    return jsonify({'error': 'Invalid file'}), 400

@app.route('/delete-pdf', methods=['POST'])
def delete_pdf():
    data = request.get_json()
    filename = data.get('filename')
    file_path = os.path.join(UPLOAD_FOLDER, filename)
    if os.path.exists(file_path):
        os.remove(file_path)
        return jsonify({'message': 'Deleted successfully'})
    return jsonify({'error': 'File not found'}), 404

if __name__ == '__main__':
    app.run(debug=True, port=5000)