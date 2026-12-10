
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";

import {
  getAuth,
  signInAnonymously
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js";

import {
  getDatabase,
  ref,
  onValue
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyA_h0Xdx8ETkvq5LUHYGf-S32O9vK_iHqo",
  authDomain: "ajedrez-web-73433.firebaseapp.com",
  databaseURL: "https://ajedrez-web-73433-default-rtdb.firebaseio.com",
  projectId: "ajedrez-web-73433",
  storageBucket: "ajedrez-web-73433.firebasestorage.app",
  messagingSenderId: "946785463394",
  appId: "1:946785463394:web:18282a5586c7b809b6753b"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getDatabase(app);

export function iniciarSesionAnonima() {
  return signInAnonymously(auth);
}


// Comprueba la conexión real del cliente con Realtime Database sin
// leer ni escribir datos de las salas. La ruta .info/connected es de Firebase.
export function esperarConexionRealtimeDatabase(timeoutMs = 12000) {
  return new Promise((resolve, reject) => {
    let terminado = false;
    let unsubscribe = () => {};
    const timeout = setTimeout(() => finalizar(new Error('No se pudo establecer conexión con Realtime Database.')), timeoutMs);
    function finalizar(error, conectado) {
      if (terminado) return;
      terminado = true;
      clearTimeout(timeout);
      unsubscribe();
      if (error) reject(error);
      else resolve(conectado);
    }
    unsubscribe = onValue(ref(db, '.info/connected'), snapshot => {
      if (snapshot.val() === true) finalizar(null, true);
    }, error => finalizar(error));
  });
}
