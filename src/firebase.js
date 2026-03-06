// src/firebase.js
import { initializeApp } from "firebase/app";
import { getDatabase } from "firebase/database";

// Your exact config from screenshot
const firebaseConfig = {
  apiKey: "AIzaSyAItazSyAFLy9bAtMH8jRQXuA0y1hBhN8A",
  authDomain: "vehicle-health-monitor-e7d040.firebaseapp.com",
  databaseURL: "https://vehicle-health-monitor-e7d040-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "vehicle-health-monitor-e7d040",
  storageBucket: "vehicle-health-monitor-e7d040.firebasestorage.app",
  messagingSenderId: "281653831294",
  appId: "1:281653831294:web:533b8a5b5d9b1e3d2f3d3a"
};

const app = initializeApp(firebaseConfig);
export const db = getDatabase(app);