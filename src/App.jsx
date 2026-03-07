import { useEffect, useState } from 'react';
import { db, firestore } from './firebase';
import { ref, onValue } from 'firebase/database';
import { collection, getDocs } from 'firebase/firestore';
import { 
  Car, Gauge, ThermometerSun, BatteryMedium, Fuel, Volume2, FileUp, 
  Wrench, MapPin, Wifi, BarChart3, Trash2, AlertTriangle, X, RefreshCw 
} from 'lucide-react';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { parse, differenceInDays, isValid } from 'date-fns';
import 'leaflet/dist/leaflet.css';

function App() {
  const [vehiclesData, setVehiclesData] = useState({});
  const [selectedVehicleId, setSelectedVehicleId] = useState('city_cruiser');
  const [isHighway, setIsHighway] = useState(true);
  const [activeRole, setActiveRole] = useState('Driver');
  const [uploadedServices, setUploadedServices] = useState([]);
  const [selectedVehicle, setSelectedVehicle] = useState(null);
  const [modalTab, setModalTab] = useState('diagnostics');
  const [learningRan, setLearningRan] = useState(false);
  const [upcomingServices, setUpcomingServices] = useState([]);

  // LocalStorage for uploaded PDFs
  useEffect(() => {
    const saved = localStorage.getItem('uploadedServices');
    if (saved) {
      try {
        setUploadedServices(JSON.parse(saved));
      } catch (e) {
        console.error("Error loading services:", e);
      }
    }
  }, []);

  useEffect(() => {
    localStorage.setItem('uploadedServices', JSON.stringify(uploadedServices));
  }, [uploadedServices]);

  // Firebase Realtime DB - vehicles
  useEffect(() => {
    const vehiclesRef = ref(db, 'vehicles');
    const unsubscribe = onValue(vehiclesRef, (snapshot) => {
      setVehiclesData(snapshot.val() || {});
    });
    return () => unsubscribe();
  }, []);

  // Upcoming & Overdue Maintenance (Firestore)
  useEffect(() => {
    if (activeRole !== 'Fleet Manager') return;

    const fetchMaintenance = async () => {
      try {
        const intervalsSnap = await getDocs(collection(firestore, 'service_intervals'));
        const intervals = intervalsSnap.docs.map(doc => doc.data());

        const dueList = [];

        Object.entries(vehiclesData).forEach(([id, veh]) => {
          intervals.forEach(interval => {
            if (interval.appliesTo === 'all' || (interval.appliesTo && interval.appliesTo.includes(id))) {
              const lastKm = veh.lastServiceKm || 0;
              const lastDate = veh.lastServiceDate ? new Date(veh.lastServiceDate) : null;

              const dueKm = lastKm + (interval.mileageInterval || 0);
              const dueDate = lastDate ? new Date(lastDate.getTime() + (interval.timeIntervalDays * 86400000)) : null;

              const daysLeft = dueDate ? Math.ceil((dueDate - new Date()) / 86400000) : null;

              dueList.push({
                vehicle: veh.name || id.replace('_', ' '),
                service: interval.serviceType,
                dueKm,
                dueDate: dueDate ? dueDate.toLocaleDateString() : null,
                daysLeft,
                overdue: daysLeft < 0,
                urgent: daysLeft > 0 && daysLeft <= 30
              });
            }
          });
        });

        setUpcomingServices(dueList);
      } catch (err) {
        console.error("Maintenance fetch error:", err);
      }
    };

    fetchMaintenance();
  }, [activeRole, vehiclesData]);

  const currentVehicle = vehiclesData[selectedVehicleId] || {};
  const tempThreshold = isHighway ? 105 : 100;
  const isSafe = 
    (currentVehicle.engineTemp ?? 0) <= tempThreshold &&
    (currentVehicle.batteryVoltage ?? 0) >= 12 &&
    (currentVehicle.oilPressure ?? 0) >= 20 &&
    (currentVehicle.fuelLevel ?? 0) > 15;

  const vehicleList = Object.values(vehiclesData);
  const totalVehicles = vehicleList.length;
  const healthyCount = vehicleList.filter(v => (v.healthScore ?? 0) >= 80).length;
  const warningCount = vehicleList.filter(v => (v.healthScore ?? 0) >= 50 && (v.healthScore ?? 0) < 80).length;
  const criticalCount = vehicleList.filter(v => (v.healthScore ?? 0) < 50).length;
  const avgHealth = totalVehicles > 0 ? (vehicleList.reduce((sum, v) => sum + (v.healthScore ?? 0), 0) / totalVehicles).toFixed(1) : 0;

  const trendData = [
    { name: 'Jan', health: 72 },
    { name: 'Feb', health: 78 },
    { name: 'Mar', health: 81 },
    { name: 'Apr', health: 79 },
    { name: 'May', health: 84 },
    { name: 'Jun', health: Number(avgHealth) },
  ];

  const getReminder = (dueStr) => {
    if (!dueStr || dueStr === "Not found") return { text: "No due date", color: "text-gray-400" };

    const datePart = dueStr.split('or')[0].trim();
    const formats = ['dd-MMMM-yyyy', 'dd-MMM-yyyy', 'dd-MM-yyyy', 'MMMM dd, yyyy', 'dd MMMM yyyy'];
    let dueDate = null;
    for (const fmt of formats) {
      try {
        dueDate = parse(datePart, fmt, new Date());
        if (isValid(dueDate)) break;
      } catch {}
    }

    if (!dueDate) return { text: "Invalid date", color: "text-red-400" };

    const daysLeft = differenceInDays(dueDate, new Date());
    if (daysLeft < 0) return { text: `Overdue by ${Math.abs(daysLeft)} days!`, color: "text-red-600 font-bold" };
    if (daysLeft <= 30) return { text: `${daysLeft} days left (Urgent)`, color: "text-red-500 font-bold" };
    if (daysLeft <= 90) return { text: `${daysLeft} days left`, color: "text-orange-400 font-semibold" };
    return { text: `${daysLeft} days left`, color: "text-green-400" };
  };

  const handlePDFUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await fetch('http://localhost:5000/upload-service-pdf', {
        method: 'POST',
        body: formData,
      });

      const result = await response.json();

      if (response.ok) {
        alert(`PDF uploaded!\nFile: ${result.filename}`);
        setUploadedServices(prev => [...prev, {
          filename: result.filename,
          extracted: result.extracted || {}
        }]);
      } else {
        alert(`Upload failed: ${result.error}`);
      }
    } catch (error) {
      alert(`Error: ${error.message}`);
    }

    e.target.value = '';
  };

  const handleDeletePDF = async (filename, index) => {
    if (!window.confirm(`Delete ${filename}?`)) return;

    try {
      const response = await fetch('http://localhost:5000/delete-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename }),
      });

      const result = await response.json();

      if (response.ok) {
        alert(result.message);
        setUploadedServices(prev => prev.filter((_, i) => i !== index));
      } else {
        alert('Delete failed: ' + result.error);
      }
    } catch (error) {
      alert('Error deleting: ' + error.message);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#0f001a] to-[#1a0033] text-white font-sans">
      {/* Header */}
      <header className="bg-[#1a0033]/90 backdrop-blur-md p-4 border-b border-[#7c3aed]/40 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row justify-between items-center gap-4">
          <div className="flex items-center gap-3">
            <Car className="w-8 h-8 text-[#a78bfa]" />
            <div>
              <h1 className="text-2xl font-bold text-[#a78bfa]">Vehicle Health</h1>
              <p className="text-sm text-gray-400">AI-Powered Diagnostics</p>
            </div>
          </div>

          <div className="flex items-center gap-3 md:gap-6 flex-wrap justify-center">
            <button onClick={() => setActiveRole('Driver')} className={`px-5 py-2 rounded-lg font-medium transition ${activeRole === 'Driver' ? 'bg-[#7c3aed] text-white shadow-md' : 'text-gray-300 hover:text-white'}`}>
              Driver
            </button>
            <button onClick={() => setActiveRole('Mechanic')} className={`px-5 py-2 rounded-lg font-medium transition ${activeRole === 'Mechanic' ? 'bg-[#7c3aed] text-white shadow-md' : 'text-gray-300 hover:text-white'}`}>
              Mechanic
            </button>
            <button onClick={() => setActiveRole('Fleet Manager')} className={`px-5 py-2 rounded-lg font-medium transition ${activeRole === 'Fleet Manager' ? 'bg-[#7c3aed] text-white shadow-md' : 'text-gray-300 hover:text-white'}`}>
              Fleet Manager
            </button>

            <div className="flex items-center gap-3">
              <span className="bg-green-600 px-4 py-1 rounded-full text-sm font-medium flex items-center gap-2">
                <Wifi className="w-4 h-4" /> Live
              </span>
              <Volume2 className="w-6 h-6 cursor-pointer text-gray-300 hover:text-white" />
            </div>
          </div>
        </div>
      </header>

      <main className="p-6 md:p-10 max-w-7xl mx-auto">
        {/* Driver Tab */}
        {activeRole === 'Driver' && (
          <>
            <div className="mb-8 flex justify-center">
              <select 
                value={selectedVehicleId}
                onChange={(e) => setSelectedVehicleId(e.target.value)}
                className="px-6 py-3 bg-[#2a1f4a] rounded-xl text-lg border border-[#7c3aed]"
              >
                <option value="city_cruiser">City Cruiser</option>
                <option value="highway_star">Highway Star</option>
                <option value="urban_runner">Urban Runner</option>
              </select>
            </div>

            <div className="flex justify-center mb-12">
              <div className="relative w-80 h-80 md:w-[420px] md:h-[420px]">
                <div className={`w-full h-full rounded-full flex items-center justify-center shadow-2xl border-4 ${isSafe ? 'border-green-500 bg-gradient-to-br from-green-900/30 to-green-700/20' : 'border-red-500 bg-gradient-to-br from-red-900/30 to-red-700/20'}`}>
                  <div className="text-center">
                    <span className="text-9xl font-black drop-shadow-lg">{isSafe ? '✓' : '!'}</span>
                    <h2 className={`text-4xl md:text-5xl font-extrabold mt-4 ${isSafe ? 'text-green-400' : 'text-red-500'}`}>
                      {isSafe ? 'SAFE TO DRIVE' : 'NOT SAFE'}
                    </h2>
                    <p className="text-lg text-gray-300 mt-3">
                      {currentVehicle.name || selectedVehicleId.replace('_', ' ')} is {isSafe ? 'in good condition' : 'showing critical issues'}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-6 mb-12">
              <div className="bg-[#1a0033]/70 p-6 rounded-xl text-center border border-gray-700">
                <ThermometerSun className="w-12 h-12 mx-auto mb-3 text-orange-400" />
                <p className="text-gray-400 mb-1">Engine Temp</p>
                <p className={`text-4xl font-bold ${currentVehicle.engineTemp > tempThreshold ? 'text-red-500' : 'text-green-400'}`}>
                  {currentVehicle.engineTemp ?? '--'}°C
                </p>
              </div>
              <div className="bg-[#1a0033]/70 p-6 rounded-xl text-center border border-gray-700">
                <BatteryMedium className="w-12 h-12 mx-auto mb-3 text-blue-400" />
                <p className="text-gray-400 mb-1">Battery Voltage</p>
                <p className={`text-4xl font-bold ${currentVehicle.batteryVoltage < 12 ? 'text-red-500' : 'text-green-400'}`}>
                  {currentVehicle.batteryVoltage ?? '--'}V
                </p>
              </div>
              <div className="bg-[#1a0033]/70 p-6 rounded-xl text-center border border-gray-700">
                <Gauge className="w-12 h-12 mx-auto mb-3 text-yellow-400" />
                <p className="text-gray-400 mb-1">Oil Pressure</p>
                <p className={`text-4xl font-bold ${currentVehicle.oilPressure < 20 ? 'text-red-500' : 'text-green-400'}`}>
                  {currentVehicle.oilPressure ?? '--'} PSI
                </p>
              </div>
              <div className="bg-[#1a0033]/70 p-6 rounded-xl text-center border border-gray-700">
                <Fuel className="w-12 h-12 mx-auto mb-3 text-purple-400" />
                <p className="text-gray-400 mb-1">Fuel Level</p>
                <p className={`text-4xl font-bold ${currentVehicle.fuelLevel < 15 ? 'text-red-500' : 'text-green-400'}`}>
                  {currentVehicle.fuelLevel ?? '--'}%
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row justify-center gap-6 mb-8">
              <button className="flex items-center justify-center gap-3 px-10 py-5 bg-green-700 rounded-xl text-lg font-bold hover:bg-green-600 transition w-full sm:w-auto">
                <Volume2 className="w-6 h-6" /> Sound On
              </button>

              <button 
                onClick={() => document.getElementById('pdf-upload').click()}
                className="flex items-center justify-center gap-3 px-10 py-5 bg-[#7c3aed] rounded-xl text-lg font-bold hover:bg-[#8b5cf6] transition w-full sm:w-auto"
              >
                <FileUp className="w-6 h-6" /> Upload Service PDF
              </button>

              <input
                type="file"
                id="pdf-upload"
                accept="application/pdf"
                style={{ display: 'none' }}
                onChange={handlePDFUpload}
              />
            </div>

            {uploadedServices.length > 0 && (
              <>
                <div className="bg-[#1a0033]/80 p-6 rounded-2xl border border-[#7c3aed]/30 shadow-xl mb-8">
                  <h3 className="text-xl font-bold text-[#a78bfa] mb-4">Service History</h3>
                  <div className="space-y-6">
                    {uploadedServices.map((service, index) => (
                      <div key={index} className="bg-[#2a1f4a]/60 p-4 rounded-xl border-l-4 border-[#c084fc] flex justify-between items-start gap-4">
                        <div className="flex-1">
                          <p className="font-medium text-lg">{service.filename}</p>
                          <div className="mt-2 grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                            <div>
                              <p className="text-gray-400">Service Date</p>
                              <p className="font-bold">{service.extracted?.service_date || 'N/A'}</p>
                            </div>
                            <div>
                              <p className="text-gray-400">Mileage</p>
                              <p className="font-bold">{service.extracted?.mileage || 'N/A'}</p>
                            </div>
                            <div>
                              <p className="text-gray-400">Next Due</p>
                              <p className="font-bold">{service.extracted?.next_due || 'N/A'}</p>
                            </div>
                          </div>
                        </div>

                        <button
                          onClick={() => handleDeletePDF(service.filename, index)}
                          className="bg-red-600/80 hover:bg-red-700 px-4 py-2 rounded-lg text-sm font-medium transition flex items-center gap-2"
                        >
                          <Trash2 className="w-4 h-4" /> Delete
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-[#1a0033]/80 p-6 rounded-2xl border border-[#ff6b6b]/40 shadow-xl">
                  <h3 className="text-xl font-bold text-[#ff6b6b] mb-4 flex items-center gap-2">
                    <AlertTriangle className="w-6 h-6" /> Upcoming Service Reminders
                  </h3>
                  <div className="space-y-4">
                    {uploadedServices.map((service, index) => {
                      const reminder = getReminder(service.extracted?.next_due || 'Not found');
                      return (
                        <div 
                          key={index} 
                          className={`p-4 rounded-xl flex justify-between items-center border-l-4 ${
                            reminder.days < 0 ? 'border-red-600 bg-red-950/20' :
                            reminder.days <= 30 ? 'border-red-500 bg-red-950/10' :
                            reminder.days <= 90 ? 'border-orange-500 bg-orange-950/10' :
                            'border-green-500 bg-green-950/10'
                          }`}
                        >
                          <div>
                            <p className="font-medium">{service.filename}</p>
                            <p className="text-sm text-gray-300 mt-1">
                              Next Due: {service.extracted?.next_due || 'N/A'}
                            </p>
                          </div>
                          <p className={`text-right font-bold ${reminder.color}`}>
                            {reminder.text}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </>
        )}

        {/* Mechanic Tab */}
        {activeRole === 'Mechanic' && (
          <>
            <h2 className="text-3xl md:text-4xl font-bold text-[#d1b4ff] mb-8 flex items-center gap-4">
              <Wrench className="w-10 h-10 text-[#c084fc]" /> Mechanic Diagnostic Queue
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {Object.keys(vehiclesData).map((id) => {
                const v = vehiclesData[id];
                return (
                  <div key={id} className="bg-gradient-to-br from-[#1e1640] to-[#2a1f4a] p-6 rounded-2xl border border-[#4a3a7a]/60 hover:border-[#c084fc]/60 transition shadow-2xl">
                    <div className="flex justify-between items-center mb-4">
                      <h3 className="text-2xl font-bold text-[#d1b4ff] capitalize">{v.name || id.replace('_', ' ')}</h3>
                      <span className={`px-5 py-2 rounded-full text-sm font-medium shadow ${
                        (v.healthScore ?? 0) >= 80 ? 'bg-green-600/90' : 
                        (v.healthScore ?? 0) >= 50 ? 'bg-orange-600/90' : 'bg-red-600/90'
                      }`}>
                        {(v.healthScore ?? 0)}% Health
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-5 text-base">
                      <div>
                        <p className="text-gray-300">Engine Temp</p>
                        <p className={`font-bold ${(v.engineTemp ?? 0) > 105 ? 'text-red-400' : 'text-green-400'}`}>
                          {v.engineTemp ?? '--'}°C
                        </p>
                      </div>
                      <div>
                        <p className="text-gray-300">Battery</p>
                        <p className={`font-bold ${(v.batteryVoltage ?? 0) < 12 ? 'text-red-400' : 'text-green-400'}`}>
                          {v.batteryVoltage ?? '--'}V
                        </p>
                      </div>
                    </div>
                    <button 
                      className="mt-6 w-full py-3 bg-[#3a2f5a] hover:bg-[#4a3f6a] rounded-xl text-lg font-medium transition"
                      onClick={() => {
                        setSelectedVehicle(id);
                        setModalTab('diagnostics');
                      }}
                    >
                      View Details
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="bg-gradient-to-br from-[#1e1640] to-[#2a1f4a] p-6 md:p-8 rounded-2xl border border-[#4a3a7a]/60 shadow-2xl mt-10">
              <h3 className="text-2xl md:text-3xl font-bold text-[#d1b4ff] mb-6 flex items-center gap-3">
                <MapPin className="w-8 h-8 text-[#c084fc]" /> Nearby Mechanic Shops
              </h3>

              <div className="h-[500px] sm:h-[600px] md:h-[700px] lg:h-[800px] rounded-xl overflow-hidden border border-gray-700 shadow-inner relative">
                <MapContainer center={[11.0168, 76.9558]} zoom={14} style={{ height: '100%', width: '100%' }}>
                  <TileLayer
                    attribution='© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  />
                  <Marker position={[11.0168, 76.9558]}>
                    <Popup>Current Vehicle Location</Popup>
                  </Marker>
                </MapContainer>
              </div>
            </div>
          </>
        )}

        {/* Fleet Manager Tab */}
        {activeRole === 'Fleet Manager' && (
          <div className="space-y-10">
            <h2 className="text-3xl md:text-4xl font-bold text-[#d1b4ff] mb-8 flex items-center gap-4">
              <BarChart3 className="w-10 h-10 text-[#c084fc]" /> Fleet Manager Overview
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="bg-gradient-to-br from-[#1e1640] to-[#2a1f4a] p-6 rounded-2xl border border-[#4a3a7a]/60 shadow-2xl text-center">
                <p className="text-gray-300 text-lg mb-2">Total Vehicles</p>
                <p className="text-5xl font-bold text-[#d1b4ff]">{totalVehicles}</p>
              </div>
              <div className="bg-gradient-to-br from-[#1e1640] to-[#2a1f4a] p-6 rounded-2xl border border-[#4a3a7a]/60 shadow-2xl text-center">
                <p className="text-gray-300 text-lg mb-2">Healthy</p>
                <p className="text-5xl font-bold text-green-400">{healthyCount}</p>
                <p className="text-sm text-gray-400 mt-2">({((healthyCount / totalVehicles) * 100 || 0).toFixed(0)}%)</p>
              </div>
              <div className="bg-gradient-to-br from-[#1e1640] to-[#2a1f4a] p-6 rounded-2xl border border-[#4a3a7a]/60 shadow-2xl text-center">
                <p className="text-gray-300 text-lg mb-2">Warning</p>
                <p className="text-5xl font-bold text-orange-400">{warningCount}</p>
              </div>
              <div className="bg-gradient-to-br from-[#1e1640] to-[#2a1f4a] p-6 rounded-2xl border border-[#4a3a7a]/60 shadow-2xl text-center">
                <p className="text-gray-300 text-lg mb-2">Critical</p>
                <p className="text-5xl font-bold text-red-400">{criticalCount}</p>
              </div>
            </div>

            {/* New: Upcoming & Overdue Maintenance Card */}
            <div className="bg-gradient-to-br from-[#1e1640] to-[#2a1f4a] p-8 rounded-2xl border border-[#4a3a7a]/60 shadow-2xl">
              <h3 className="text-2xl font-bold text-[#d1b4ff] mb-6 flex items-center gap-3">
                <AlertTriangle className="w-8 h-8 text-yellow-400" /> Upcoming & Overdue Maintenance
              </h3>

              {upcomingServices.length === 0 ? (
                <p className="text-gray-400 text-center py-10">No upcoming or overdue maintenance found</p>
              ) : (
                <div className="space-y-4 max-h-96 overflow-y-auto pr-2">
                  {upcomingServices.map((service, index) => (
                    <div 
                      key={index}
                      className={`p-5 rounded-xl border-l-4 flex justify-between items-center ${
                        service.overdue ? 'bg-red-950/30 border-red-600' :
                        service.urgent ? 'bg-orange-950/20 border-orange-500' :
                        'bg-green-950/20 border-green-600'
                      }`}
                    >
                      <div>
                        <p className="font-medium text-lg">{service.vehicle} – {service.service}</p>
                        <p className="text-sm text-gray-300 mt-1">
                          {service.overdue 
                            ? `Overdue by ${Math.abs(service.daysLeft)} days!` 
                            : service.daysLeft 
                              ? `${service.daysLeft} days left` 
                              : `Due at ${service.dueKm.toLocaleString()} km`}
                        </p>
                      </div>
                      <div className="text-right text-sm">
                        {service.dueKm && <p>{service.dueKm.toLocaleString()} km</p>}
                        {service.dueDate && <p>{service.dueDate}</p>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Fleet Health Trend */}
            <div className="bg-gradient-to-br from-[#1e1640] to-[#2a1f4a] p-6 md:p-8 rounded-2xl border border-[#4a3a7a]/60 shadow-2xl">
              <h3 className="text-2xl font-bold text-[#d1b4ff] mb-6">Fleet Health Trend</h3>
              <p className="text-xl mb-6">Average Health: <span className="font-bold text-[#c084fc]">{avgHealth}%</span></p>

              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendData} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#4a3a7a" />
                    <XAxis dataKey="name" stroke="#b3a1e0" />
                    <YAxis stroke="#b3a1e0" domain={[0, 100]} />
                    <Tooltip contentStyle={{ backgroundColor: '#1e1640', border: '1px solid #4a3a7a', color: '#d1b4ff' }} />
                    <Legend wrapperStyle={{ color: '#d1b4ff' }} />
                    <Line type="monotone" dataKey="health" stroke="#c084fc" strokeWidth={3} dot={{ r: 6 }} activeDot={{ r: 8 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Full-screen Vehicle Details Modal */}
      {selectedVehicle && vehiclesData[selectedVehicle] && (
        <div className="fixed inset-0 bg-black/95 flex items-center justify-center z-[1000] p-4">
          <div className="bg-[#0b001a] border border-[#7c3aed]/70 rounded-2xl w-full max-w-6xl h-[95vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#4a3a7a] px-8 py-6 bg-[#1a0033]">
              <h2 className="text-4xl font-bold text-[#a78bfa]">
                {vehiclesData[selectedVehicle].name || selectedVehicle.replace('_', ' ')}
              </h2>
              <button onClick={() => setSelectedVehicle(null)} className="text-5xl text-gray-300 hover:text-white transition-transform hover:scale-110">
                <X size={40} />
              </button>
            </div>

            <div className="flex border-b border-[#4a3a7a] bg-[#1a0033]">
              <button 
                onClick={() => setModalTab('diagnostics')}
                className={`flex-1 py-6 text-center font-bold text-xl transition ${modalTab === 'diagnostics' ? 'bg-[#7c3aed] text-white shadow-inner' : 'text-gray-300 hover:text-white hover:bg-[#3a2f5a]'}`}
              >
                Diagnostics
              </button>
              <button 
                onClick={() => setModalTab('ai-learning')}
                className={`flex-1 py-6 text-center font-bold text-xl transition ${modalTab === 'ai-learning' ? 'bg-[#7c3aed] text-white shadow-inner' : 'text-gray-300 hover:text-white hover:bg-[#3a2f5a]'}`}
              >
                AI Learning
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-12 bg-[#0b001a]">
              {modalTab === 'diagnostics' && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 max-w-5xl mx-auto">
                  <div className="bg-gradient-to-br from-[#2a1f4a] to-[#1e1640] p-16 rounded-3xl text-center border border-[#c084fc]/50 shadow-2xl">
                    <p className="text-4xl text-gray-300 mb-6 font-semibold">Health Score</p>
                    <p className={`text-9xl font-black ${vehiclesData[selectedVehicle].healthScore >= 80 ? 'text-green-400' : vehiclesData[selectedVehicle].healthScore >= 50 ? 'text-orange-400' : 'text-red-500'}`}>
                      {vehiclesData[selectedVehicle].healthScore || '--'}%
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-10">
                    <div className="bg-gradient-to-br from-[#2a1f4a] to-[#1e1640] p-12 rounded-3xl text-center shadow-xl border border-gray-700/50">
                      <p className="text-2xl text-gray-300 mb-5">Engine Temp</p>
                      <p className="text-8xl font-bold text-orange-400">{vehiclesData[selectedVehicle].engineTemp ?? '--'}°C</p>
                    </div>
                    <div className="bg-gradient-to-br from-[#2a1f4a] to-[#1e1640] p-12 rounded-3xl text-center shadow-xl border border-gray-700/50">
                      <p className="text-2xl text-gray-300 mb-5">Battery Voltage</p>
                      <p className="text-8xl font-bold text-blue-400">{vehiclesData[selectedVehicle].batteryVoltage ?? '--'}V</p>
                    </div>
                    <div className="bg-gradient-to-br from-[#2a1f4a] to-[#1e1640] p-12 rounded-3xl text-center shadow-xl border border-gray-700/50">
                      <p className="text-2xl text-gray-300 mb-5">Oil Pressure</p>
                      <p className="text-8xl font-bold text-yellow-400">{vehiclesData[selectedVehicle].oilPressure ?? '--'} PSI</p>
                    </div>
                    <div className="bg-gradient-to-br from-[#2a1f4a] to-[#1e1640] p-12 rounded-3xl text-center shadow-xl border border-gray-700/50">
                      <p className="text-2xl text-gray-300 mb-5">Fuel Level</p>
                      <p className="text-8xl font-bold text-purple-400">{vehiclesData[selectedVehicle].fuelLevel ?? '--'}%</p>
                    </div>
                  </div>
                </div>
              )}

              {modalTab === 'ai-learning' && (
                <div className="space-y-16 max-w-5xl mx-auto">
                  <div className="bg-gradient-to-br from-[#1e1640] to-[#2a1f4a] border border-[#7c3aed]/60 rounded-3xl p-16 shadow-2xl">
                    <div className="flex flex-col lg:flex-row justify-between items-start gap-12 mb-16">
                      <div>
                        <h3 className="text-6xl font-extrabold text-[#d1b4ff] flex items-center gap-6 mb-6">
                          <RefreshCw className="w-16 h-16 text-[#a78bfa]" /> Recursive Learning Engine
                        </h3>
                        <p className="text-gray-300 text-2xl leading-relaxed">
                          The system learns from vehicle data to improve predictions
                        </p>
                      </div>
                      <button 
                        onClick={() => {
                          setLearningRan(true);
                          alert('Learning engine running... Insights updated!');
                        }}
                        className="bg-gradient-to-r from-[#7c3aed] to-[#a78bfa] hover:from-[#8b5cf6] hover:to-[#c084fc] px-16 py-10 rounded-3xl text-4xl font-bold flex items-center gap-6 transition transform hover:scale-105 shadow-2xl whitespace-nowrap"
                      >
                        <RefreshCw size={40} /> Run Learning
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-12">
                      <div className="bg-[#2a1f4a]/70 p-12 rounded-3xl text-center shadow-inner border border-gray-600/50">
                        <p className="text-3xl text-gray-300 mb-5">Avg. Accuracy</p>
                        <p className="text-9xl font-black text-[#a78bfa]">{learningRan ? '89%' : '82%'}</p>
                      </div>
                      <div className="bg-[#2a1f4a]/70 p-12 rounded-3xl text-center shadow-inner border border-gray-600/50">
                        <p className="text-3xl text-gray-300 mb-5">Learned Rules</p>
                        <p className="text-9xl font-black text-green-400">{learningRan ? '1' : '0'}</p>
                      </div>
                      <div className="bg-[#2a1f4a]/70 p-12 rounded-3xl text-center shadow-inner border border-gray-600/50">
                        <p className="text-3xl text-gray-300 mb-5">Insights</p>
                        <p className="text-9xl font-black text-orange-400">{learningRan ? '3' : '0'}</p>
                      </div>
                    </div>
                  </div>

                  <div>
                    <h4 className="text-4xl font-bold text-[#ff6b6b] mb-12 text-center">Recent Insights</h4>
                    <div className="space-y-12">
                      {learningRan ? (
                        <>
                          <div className="bg-gradient-to-r from-[#2a1f4a] to-[#1e1640] p-12 rounded-3xl border-l-8 border-[#7c3aed] shadow-xl">
                            <p className="font-extrabold text-[#a78bfa] text-4xl mb-6">Engine temperature threshold adjusted</p>
                            <p className="text-gray-200 text-2xl leading-relaxed">
                              From 100°C to 102°C for highway driving based on historical data analysis.
                            </p>
                            <div className="flex justify-between text-xl text-gray-400 mt-8">
                              <span className="font-semibold">Confidence: 87%</span>
                              <span>10:02:20 AM</span>
                            </div>
                          </div>

                          <div className="bg-gradient-to-r from-[#2a1f4a] to-[#1e1640] p-12 rounded-3xl border-l-8 border-[#7c3aed] shadow-xl">
                            <p className="font-extrabold text-[#a78bfa] text-4xl mb-6">New pattern detected: Battery voltage drops faster</p>
                            <p className="text-gray-200 text-2xl leading-relaxed">
                              Battery voltage drops 15% faster in vehicles with mileage &gt; 80,000 km.
                            </p>
                            <div className="flex justify-between text-xl text-gray-400 mt-8">
                              <span className="font-semibold">Confidence: 79%</span>
                              <span>9:02:20 AM</span>
                            </div>
                          </div>

                          <div className="bg-gradient-to-r from-[#2a1f4a] to-[#1e1640] p-12 rounded-3xl border-l-8 border-[#7c3aed] shadow-xl">
                            <p className="font-extrabold text-[#a78bfa] text-4xl mb-6">Failure prediction accuracy improved</p>
                            <p className="text-gray-200 text-2xl leading-relaxed">
                              For oil pressure related issues from 82% to 89%.
                            </p>
                            <div className="flex justify-between text-xl text-gray-400 mt-8">
                              <span className="font-semibold">Confidence: 94%</span>
                              <span>8:02:20 AM</span>
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="bg-gradient-to-r from-[#2a1f4a] to-[#1e1640] p-20 rounded-3xl text-center shadow-xl">
                          <p className="text-gray-300 text-4xl py-20 font-medium">
                            Click "Run Learning" to generate new insights based on vehicle data.
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;