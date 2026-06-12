import React, { useState, useEffect } from 'react';
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useNavigate,
  useParams,
  Link
} from 'react-router-dom';
import axios from 'axios';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar
} from 'recharts';

const API_URL = 'http://127.0.0.1:5000/api';

axios.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
  },
  (error) => Promise.reject(error)
);

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
        <Route path="/sensor/:id" element={<ProtectedRoute><SensorDetails /></ProtectedRoute>} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

function ProtectedRoute({ children }) {
  const token = localStorage.getItem('token');
  if (!token) return <Navigate to="/login" replace />;
  return children;
}

function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e.preventDefault();

    try {
      const res = await axios.post(`${API_URL}/login`, { username, password });

      localStorage.setItem('token', res.data.access_token);
      localStorage.setItem('role', res.data.role);
      localStorage.setItem('fullName', res.data.full_name);

      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.message || 'Σφάλμα σύνδεσης');
    }
  };

  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', backgroundColor: '#f0f2f5', fontFamily: 'sans-serif' }}>
      <form onSubmit={handleLogin} style={{ background: 'white', padding: '40px', borderRadius: '10px', boxShadow: '0 4px 12px rgba(0,0,0,0.1)', width: '320px' }}>
        <h2 style={{ textAlign: 'center', marginBottom: '24px', color: '#1890ff' }}>Σύνδεση στο Σύστημα</h2>

        {error && <p style={{ color: 'red', textAlign: 'center' }}>{error}</p>}

        <div style={{ marginBottom: '16px' }}>
          <label style={{ display: 'block', marginBottom: '8px' }}>Username:</label>
          <input
            type="text"
            value={username}
            onChange={e => setUsername(e.target.value)}
            required
            style={{ width: '100%', padding: '8px', boxSizing: 'border-box', borderRadius: '4px', border: '1px solid #d9d9d9' }}
          />
        </div>

        <div style={{ marginBottom: '24px' }}>
          <label style={{ display: 'block', marginBottom: '8px' }}>Password:</label>
          <input
            type="password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            required
            style={{ width: '100%', padding: '8px', boxSizing: 'border-box', borderRadius: '4px', border: '1px solid #d9d9d9' }}
          />
        </div>

        <button type="submit" style={{ width: '100%', padding: '10px', backgroundColor: '#1890ff', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '16px' }}>
          Είσοδος
        </button>
      </form>
    </div>
  );
}

function Dashboard() {
  const [stats, setStats] = useState({
    total_sensors: 0,
    total_users: 0,
    avg_temp: 0,
    avg_hum: 0,
    total_measurements: 0
  });

  const [sensors, setSensors] = useState([]);
  const [users, setUsers] = useState([]);
  const [categories, setCategories] = useState([]);

  const [showSensorModal, setShowSensorModal] = useState(false);
  const [showUserModal, setShowUserModal] = useState(false);

  const [editingSensor, setEditingSensor] = useState(null);
  const [editingUser, setEditingUser] = useState(null);

  const [sensorForm, setSensorForm] = useState({
    name: '',
    description: '',
    category_ids: []
  });

  const [userForm, setUserForm] = useState({
    username: '',
    password: '',
    full_name: '',
    email: '',
    role: 'user'
  });

  const role = localStorage.getItem('role');
  const fullName = localStorage.getItem('fullName');
  const navigate = useNavigate();

  const loadDashboardData = async () => {
    try {
      const statsRes = await axios.get(`${API_URL}/dashboard/stats`);
      setStats(statsRes.data);

      const sensorsRes = await axios.get(`${API_URL}/sensors`);
      setSensors(sensorsRes.data);

      if (role === 'admin') {
        const usersRes = await axios.get(`${API_URL}/users`);
        setUsers(usersRes.data);

        const catRes = await axios.get(`${API_URL}/categories`);
        setCategories(catRes.data);
      }
    } catch (err) {
      console.error('Σφάλμα κατά τη φόρτωση δεδομένων', err);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, []);

  const handleLogout = () => {
    localStorage.clear();
    navigate('/login');
  };

  const resetSensorForm = () => {
    setEditingSensor(null);
    setSensorForm({
      name: '',
      description: '',
      category_ids: []
    });
  };

  const getCategoryIdsFromSensor = (sensor) => {
    if (sensor.category_ids) return sensor.category_ids;

    return categories
      .filter(c => sensor.category?.includes(c.name))
      .map(c => c.id);
  };

  const handleEditSensor = (sensor) => {
    setEditingSensor(sensor);
    setSensorForm({
      name: sensor.name,
      description: sensor.description || '',
      category_ids: getCategoryIdsFromSensor(sensor)
    });
    setShowSensorModal(true);
  };

  const handleSensorSubmit = async (e) => {
    e.preventDefault();

    if (sensorForm.category_ids.length === 0) {
      alert('Πρέπει να επιλέξεις τουλάχιστον μία κατηγορία μέτρησης.');
      return;
    }

    if (editingSensor) {
      await axios.put(`${API_URL}/sensors/${editingSensor.id}`, sensorForm);
    } else {
      await axios.post(`${API_URL}/sensors`, sensorForm);
    }

    setShowSensorModal(false);
    resetSensorForm();
    loadDashboardData();
  };

  const handleDeleteSensor = async (id) => {
    if (window.confirm('Διαγραφή αισθητήρα;')) {
      await axios.delete(`${API_URL}/sensors/${id}`);
      loadDashboardData();
    }
  };

  const resetUserForm = () => {
    setEditingUser(null);
    setUserForm({
      username: '',
      password: '',
      full_name: '',
      email: '',
      role: 'user'
    });
  };

  const handleEditUser = (user) => {
    setEditingUser(user);
    setUserForm({
      username: user.username,
      password: '',
      full_name: user.full_name,
      email: user.email,
      role: user.role
    });
    setShowUserModal(true);
  };

  const handleUserSubmit = async (e) => {
    e.preventDefault();

    if (editingUser) {
      await axios.put(`${API_URL}/users/${editingUser.id}`, userForm);
    } else {
      await axios.post(`${API_URL}/users`, userForm);
    }

    setShowUserModal(false);
    resetUserForm();
    loadDashboardData();
  };

  const handleDeleteUser = async (id) => {
    if (window.confirm('Διαγραφή χρήστη;')) {
      await axios.delete(`${API_URL}/users/${id}`);
      loadDashboardData();
    }
  };

  const tempCount = sensors.filter(s => s.category?.includes('Θερμοκρασία')).length;
  const humCount = sensors.filter(s => s.category?.includes('Υγρασία')).length;

  const pieData = [
    { name: 'Θερμοκρασία', value: tempCount || 1 },
    { name: 'Υγρασία', value: humCount || 1 }
  ];

  const barData = sensors.map(s => ({
    name: s.name.length > 12 ? s.name.substring(0, 12) + '...' : s.name,
    value: s.measurements_count || 0
  }));
  const COLORS = ['#ff4d4f', '#1890ff'];

  return (
    <div style={{ padding: '24px', fontFamily: 'sans-serif', backgroundColor: '#f5f7fa', minHeight: '100vh' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', background: 'white', padding: '16px', borderRadius: '8px', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
        <h2>Κεντρικός Πίνακας Ελέγχου</h2>
        <div>
          <span style={{ marginRight: '16px' }}>Χρήστης: <strong>{fullName}</strong> ({role})</span>
          <button onClick={handleLogout} style={{ padding: '6px 12px', backgroundColor: '#ff4d4f', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>
            Αποσύνδεση
          </button>
        </div>
      </div>

    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '16px', marginBottom: '24px' }}>
        <SummaryCard title="Αισθητήρες" value={stats.total_sensors} color="#1890ff" />
        <SummaryCard title="Χρήστες" value={stats.total_users} color="#52c41a" />
        <SummaryCard title="Μέση Θερμ." value={`${stats.avg_temp} °C`} color="#ff4d4f" />
        <SummaryCard title="Μέση Υγρασία" value={`${stats.avg_hum} %`} color="#00bcd4" />
        <SummaryCard title="Καταγραφές" value={stats.total_measurements} color="#722ed1" />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: '24px' }}>
        <div style={{ background: 'white', padding: '20px', borderRadius: '8px', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '16px' }}>
            <h3>Κατάλογος Αισθητήρων</h3>

            {role === 'admin' && (
              <button
                onClick={() => {
                  resetSensorForm();
                  setShowSensorModal(true);
                }}
                style={{ padding: '6px 12px', backgroundColor: '#1890ff', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer' }}
              >
                + Νέος Αισθητήρας
              </button>
            )}
          </div>

          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr style={{ background: '#fafafa', borderBottom: '2px solid #f0f0f0' }}>
                <th style={{ padding: '12px' }}>ID</th>
                <th>Όνομα</th>
                <th>Κατηγορία</th>
                <th>Ενέργειες</th>
              </tr>
            </thead>
            <tbody>
              {sensors.map(s => (
                <tr key={s.id} style={{ borderBottom: '1px solid #f0f0f0' }}>
                  <td style={{ padding: '12px' }}>{s.id}</td>
                  <td>
                    <Link to={`/sensor/${s.id}`} style={{ color: '#1890ff', textDecoration: 'none' }}>
                      {s.name}
                    </Link>
                  </td>
                  <td>{s.category}</td>
                  <td>
                    {role === 'admin' && (
                      <>
                        <button onClick={() => handleEditSensor(s)} style={{ marginRight: '8px', padding: '4px 8px', backgroundColor: '#faad14', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>
                          Επεξεργασία
                        </button>
                        <button onClick={() => handleDeleteSensor(s.id)} style={{ padding: '4px 8px', backgroundColor: '#ff4d4f', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>
                          Διαγραφή
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div style={{ background: 'white', padding: '20px', borderRadius: '8px', boxShadow: '0 2px 4px rgba(0,0,0,0.05)', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <h3>Κατανομή Αισθητήρων</h3>
          <PieChart width={200} height={200}>
            <Pie data={pieData} cx={100} cy={100} innerRadius={60} outerRadius={80} paddingAngle={5} dataKey="value">
              {pieData.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
              ))}
            </Pie>
            <Tooltip />
          </PieChart>
          <div style={{ marginTop: '10px' }}>
            <span style={{ color: '#ff4d4f', marginRight: '15px' }}>● Θερμοκρασία</span>
            <span style={{ color: '#1890ff' }}>● Υγρασία</span>
          </div>
        </div>

        <div style={{ background: 'white', padding: '20px', borderRadius: '8px', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
          <h3>Δραστηριότητα Αισθητήρων</h3>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={barData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" tick={{fontSize: 12}} />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="value" name="Σύνολο Καταγραφών" fill="#722ed1" radius={[4, 4, 0, 0]} barSize={40} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {role === 'admin' && (
        <div style={{ background: 'white', padding: '20px', borderRadius: '8px', boxShadow: '0 2px 4px rgba(0,0,0,0.05)', marginTop: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '16px' }}>
            <h3>Διαχείριση Χρηστών (Μόνο Διαχειριστές)</h3>

            <button
              onClick={() => {
                resetUserForm();
                setShowUserModal(true);
              }}
              style={{ padding: '6px 12px', backgroundColor: '#52c41a', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer' }}
            >
              + Νέος Χρήστης
            </button>
          </div>

          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr style={{ background: '#fafafa', borderBottom: '2px solid #f0f0f0' }}>
                <th style={{ padding: '12px' }}>Username</th>
                <th>Ονοματεπώνυμο</th>
                <th>Email</th>
                <th>Ρόλος</th>
                <th>Ενέργειες</th>
              </tr>
            </thead>
            <tbody>
              {users.map(u => (
                <tr key={u.id} style={{ borderBottom: '1px solid #f0f0f0' }}>
                  <td style={{ padding: '12px' }}>{u.username}</td>
                  <td>{u.full_name}</td>
                  <td>{u.email}</td>
                  <td>{u.role}</td>
                  <td>
                    <button onClick={() => handleEditUser(u)} style={{ marginRight: '8px', padding: '4px 8px', backgroundColor: '#faad14', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>
                      Επεξεργασία
                    </button>
                    <button onClick={() => handleDeleteUser(u.id)} style={{ padding: '4px 8px', backgroundColor: '#ff4d4f', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>
                      Διαγραφή
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showSensorModal && (
        <Modal>
          <form onSubmit={handleSensorSubmit} style={{ background: 'white', padding: '30px', borderRadius: '8px', width: '400px' }}>
            <h3>{editingSensor ? 'Επεξεργασία Αισθητήρα' : 'Προσθήκη Νέου Αισθητήρα'}</h3>

            <label>Όνομα:</label>
            <input type="text" required value={sensorForm.name} onChange={e => setSensorForm({ ...sensorForm, name: e.target.value })} style={inputStyle} />

            <label>Περιγραφή:</label>
            <textarea value={sensorForm.description} onChange={e => setSensorForm({ ...sensorForm, description: e.target.value })} style={inputStyle} />

            <label>Κατηγορίες:</label>
            <div style={{ marginBottom: '16px' }}>
              {categories.map(c => (
                <div key={c.id}>
                  <input
                    type="checkbox"
                    checked={sensorForm.category_ids.includes(c.id)}
                    onChange={e => {
                      const ids = e.target.checked
                        ? [...sensorForm.category_ids, c.id]
                        : sensorForm.category_ids.filter(id => id !== c.id);

                      setSensorForm({ ...sensorForm, category_ids: ids });
                    }}
                  />{' '}
                  {c.name}
                </div>
              ))}
            </div>

            <button type="submit" style={{ padding: '8px 16px', backgroundColor: '#1890ff', color: 'white', border: 'none', marginRight: '10px', cursor: 'pointer' }}>
              {editingSensor ? 'Ενημέρωση' : 'Αποθήκευση'}
            </button>
            <button type="button" onClick={() => { setShowSensorModal(false); resetSensorForm(); }} style={{ padding: '8px 16px', cursor: 'pointer' }}>
              Ακύρωση
            </button>
          </form>
        </Modal>
      )}

      {showUserModal && (
        <Modal>
          <form onSubmit={handleUserSubmit} style={{ background: 'white', padding: '30px', borderRadius: '8px', width: '400px' }}>
            <h3>{editingUser ? 'Επεξεργασία Χρήστη' : 'Δημιουργία Νέου Χρήστη'}</h3>

            <input type="text" placeholder="Username" required disabled={!!editingUser} value={userForm.username} onChange={e => setUserForm({ ...userForm, username: e.target.value })} style={inputStyle} />
            <input type="password" placeholder={editingUser ? 'Νέος κωδικός (προαιρετικά)' : 'Password'} required={!editingUser} value={userForm.password} onChange={e => setUserForm({ ...userForm, password: e.target.value })} style={inputStyle} />
            <input type="text" placeholder="Ονοματεπώνυμο" required value={userForm.full_name} onChange={e => setUserForm({ ...userForm, full_name: e.target.value })} style={inputStyle} />
            <input type="email" placeholder="Email" required value={userForm.email} onChange={e => setUserForm({ ...userForm, email: e.target.value })} style={inputStyle} />

            <select value={userForm.role} onChange={e => setUserForm({ ...userForm, role: e.target.value })} style={inputStyle}>
              <option value="user">Απλός Χρήστης</option>
              <option value="admin">Διαχειριστής</option>
            </select>

            <button type="submit" style={{ padding: '8px 16px', backgroundColor: '#52c41a', color: 'white', border: 'none', marginRight: '10px', cursor: 'pointer' }}>
              {editingUser ? 'Ενημέρωση' : 'Δημιουργία'}
            </button>
            <button type="button" onClick={() => { setShowUserModal(false); resetUserForm(); }} style={{ padding: '8px 16px', cursor: 'pointer' }}>
              Ακύρωση
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}

function SummaryCard({ title, value, color }) {
  return (
    <div style={{ background: 'white', padding: '20px', borderRadius: '8px', textAlign: 'center', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
      <h3>{title}</h3>
      <p style={{ fontSize: '28px', color, margin: '10px 0' }}>{value}</p>
    </div>
  );
}

function Modal({ children }) {
  return (
    <div style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1000 }}>
      {children}
    </div>
  );
}

const inputStyle = {
  width: '100%',
  padding: '6px',
  marginBottom: '10px',
  boxSizing: 'border-box'
};

function SensorDetails() {
  const { id } = useParams();
  const [sensor, setSensor] = useState(null);
  const [measurements, setMeasurements] = useState([]);
  const [resolution, setResolution] = useState('hour');
  const navigate = useNavigate();

  useEffect(() => {
    const fetchDetails = async () => {
      try {
        const res = await axios.get(`${API_URL}/sensors/${id}/measurements?resolution=${resolution}`);
        setSensor(res.data.sensor);
        setMeasurements(res.data.data);
      } catch (err) {
        console.error(err);
      }
    };

    fetchDetails();
  }, [id, resolution]);

  if (!sensor) return <div style={{ padding: '24px' }}>Φόρτωση δεδομένων...</div>;

  // Ελέγχουμε τι υποστηρίζει ο αισθητήρας
  const hasTemp = sensor.category.includes('Θερμοκρασία');
  const hasHum = sensor.category.includes('Υγρασία');

  return (
    <div style={{ padding: '24px', fontFamily: 'sans-serif', backgroundColor: '#f5f7fa', minHeight: '100vh' }}>
      
      {/* Κουμπί Επιστροφής & Φίλτρο Χρόνου (κοινό και για τα 2 διαγράμματα) */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <button onClick={() => navigate('/dashboard')} style={{ padding: '8px 16px', backgroundColor: '#1890ff', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: '500' }}>
          ← Επιστροφή στο Dashboard
        </button>
        <div>
          <label style={{ marginRight: '8px', fontWeight: 'bold' }}>Χρονική Ανάλυση:</label>
          <select value={resolution} onChange={e => setResolution(e.target.value)} style={{ padding: '6px', borderRadius: '4px', border: '1px solid #d9d9d9' }}>
            <option value="hour">Ανά Ώρα</option>
            <option value="day">Ανά Ημέρα</option>
            <option value="month">Ανά Μήνα</option>
          </select>
        </div>
      </div>

      {/* Πληροφορίες Αισθητήρα */}
      <div style={{ background: 'white', padding: '20px', borderRadius: '8px', marginBottom: '24px', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
        <h2>{sensor.name}</h2>
        <p><strong>Περιγραφή:</strong> {sensor.description || 'Δεν υπάρχει περιγραφή'}</p>
        <p><strong>Κατηγορίες Λειτουργίας:</strong> {sensor.category}</p>
      </div>

      {/* Διάγραμμα Θερμοκρασίας (Αν το υποστηρίζει) */}
      {hasTemp && (
        <div style={{ background: 'white', padding: '20px', borderRadius: '8px', marginBottom: '24px', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
          <h3 style={{ color: '#ff4d4f', marginBottom: '20px' }}>Ιστορικό Θερμοκρασίας (°C)</h3>
          <div style={{ width: '100%', height: 300 }}>
            <ResponsiveContainer>
              <LineChart data={measurements}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="time" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="value" name="Θερμοκρασία (°C)" stroke="#ff4d4f" activeDot={{ r: 8 }} strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Διάγραμμα Υγρασίας (Αν το υποστηρίζει) */}
      {hasHum && (
        <div style={{ background: 'white', padding: '20px', borderRadius: '8px', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
          <h3 style={{ color: '#1890ff', marginBottom: '20px' }}>Ιστορικό Υγρασίας (%)</h3>
          <div style={{ width: '100%', height: 300 }}>
            <ResponsiveContainer>
              <LineChart data={measurements}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="time" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="value" name="Υγρασία (%)" stroke="#1890ff" activeDot={{ r: 8 }} strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

    </div>
  );
}