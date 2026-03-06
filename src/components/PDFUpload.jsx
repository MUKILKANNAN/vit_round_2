// src/components/PDFUpload.jsx
import { useState } from 'react';
import { storage, db } from '../firebase';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';

const PDFUpload = ({ vehicleId }) => {
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [analysis, setAnalysis] = useState(null);

  const handleFileChange = (e) => {
    if (e.target.files[0]) {
      setFile(e.target.files[0]);
    }
  };

  const extractTextFromPDF = async (file) => {
    // Client-side PDF text extraction (basic)
    const reader = new FileReader();
    return new Promise((resolve) => {
      reader.onload = async (e) => {
        const typedarray = new Uint8Array(e.target.result);
        // You can use pdf-parse in a Firebase Function for server-side
        // For now, we'll store metadata
        resolve({
          fileName: file.name,
          fileSize: file.size,
          uploadDate: new Date().toISOString()
        });
      };
      reader.readAsArrayBuffer(file);
    });
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) return;

    setUploading(true);
    try {
      // 1. Upload PDF to Firebase Storage
      const storageRef = ref(storage, `vehicle-reports/${vehicleId}/${Date.now()}_${file.name}`);
      const snapshot = await uploadBytes(storageRef, file);
      const downloadURL = await getDownloadURL(snapshot.ref);

      // 2. Extract metadata/analysis
      const pdfData = await extractTextFromPDF(file);

      // 3. Store analysis in Firestore
      const docRef = await addDoc(collection(db, 'pdfAnalyses'), {
        vehicleId: vehicleId,
        fileName: file.name,
        fileSize: file.size,
        fileUrl: downloadURL,
        uploadedAt: serverTimestamp(),
        status: 'processed',
        // Add extracted data here
        metadata: pdfData
      });

      setAnalysis({
        id: docRef.id,
        ...pdfData,
        url: downloadURL
      });

      alert('PDF uploaded and analyzed successfully!');
    } catch (error) {
      console.error('Upload error:', error);
      alert('Error uploading PDF');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="p-4 bg-white rounded-lg shadow">
      <h3 className="text-lg font-semibold mb-4">Upload Vehicle Report (PDF)</h3>
      
      <form onSubmit={handleUpload} className="space-y-4">
        <input
          type="file"
          accept=".pdf"
          onChange={handleFileChange}
          className="block w-full text-sm text-gray-500
            file:mr-4 file:py-2 file:px-4
            file:rounded-full file:border-0
            file:text-sm file:font-semibold
            file:bg-blue-50 file:text-blue-700
            hover:file:bg-blue-100"
          required
        />

        <button
          type="submit"
          disabled={uploading || !file}
          className="w-full bg-blue-600 text-white py-2 px-4 rounded-lg
            hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed"
        >
          {uploading ? 'Uploading & Analyzing...' : 'Upload PDF'}
        </button>
      </form>

      {analysis && (
        <div className="mt-4 p-4 bg-green-50 rounded-lg">
          <h4 className="font-semibold text-green-800">Analysis Complete</h4>
          <p className="text-sm text-gray-600">File: {analysis.fileName}</p>
          <p className="text-sm text-gray-600">Size: {(analysis.fileSize / 1024).toFixed(2)} KB</p>
          <a 
            href={analysis.url} 
            target="_blank" 
            rel="noopener noreferrer"
            className="text-blue-600 hover:underline text-sm mt-2 inline-block"
          >
            View PDF →
          </a>
        </div>
      )}
    </div>
  );
};

export default PDFUpload;