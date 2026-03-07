// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyAxFL9bAT0tN8JjRUaXSQ4UoyD1H2h8AVs",
  authDomain: "vehicle-health-monitor-e7d40.firebaseapp.com",
  databaseURL: "https://vehicle-health-monitor-e7d40-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "vehicle-health-monitor-e7d40",
  storageBucket: "vehicle-health-monitor-e7d40.firebasestorage.app",
  messagingSenderId: "201653815294",
  appId: "1:201653815294:web:533b9a5b91e7b1e83de2af",
  measurementId: "G-8216R2XK3M"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);