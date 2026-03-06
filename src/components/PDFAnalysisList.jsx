// src/components/PDFAnalysisList.jsx
import { useEffect, useState } from 'react';
import { db } from '../firebase';
import { collection, query, where, getDocs, orderBy } from 'firebase/firestore';

const PDFAnalysisList = ({ vehicleId }) => {
  const [analyses, setAnalyses] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchAnalyses = async () => {
      const q = query(
        collection(db, 'pdfAnalyses'),
        where('vehicleId', '==', vehicleId),
        orderBy('uploadedAt', 'desc')
      );
      
      const snapshot = await getDocs(q);
      const analysesList = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      
      setAnalyses(analysesList);
      setLoading(false);
    };

    fetchAnalyses();
  }, [vehicleId]);

  if (loading) return <div>Loading analyses...</div>;

  return (
    <div className="mt-6">
      <h3 className="text-lg font-semibold mb-4">Previous Analyses</h3>
      <div className="space-y-2">
        {analyses.map(analysis => (
          <div key={analysis.id} className="p-3 border rounded-lg hover:shadow-md">
            <p className="font-medium">{analysis.fileName}</p>
            <p className="text-sm text-gray-500">
              {new Date(analysis.uploadedAt?.toDate()).toLocaleDateString()}
            </p>
            <a 
              href={analysis.fileUrl} 
              target="_blank" 
              rel="noopener noreferrer"
              className="text-blue-600 text-sm hover:underline"
            >
              View Report →
            </a>
          </div>
        ))}
      </div>
    </div>
  );
};

export default PDFAnalysisList;