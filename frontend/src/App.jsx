import { useEffect, useMemo, useState } from 'react';
import {
  Activity, ArrowDownToLine, ArrowLeft, ArrowRight, Bell, CalendarDays,
  CalendarPlus, Check, ChevronDown, ChevronLeft, ChevronRight, Clock3,
  Eye, EyeOff, Filter, LayoutDashboard, LogOut, Menu, MoreHorizontal,
  Search, Settings, ShieldCheck, Stethoscope, UserRound, Users, X,
} from 'lucide-react';

const API = import.meta.env.VITE_API_URL || '';
const emptySession = { accessToken: '', refreshToken: '', user: null };

async function request(path, options = {}) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.message || 'No se pudo completar la solicitud.');
  return payload;
}

function readSession() {
  try { return { ...emptySession, ...JSON.parse(localStorage.getItem('youcare-session') || '{}') }; }
  catch { return emptySession; }
}

function App() {
  const [session, setSession] = useState(readSession);
  const [checking, setChecking] = useState(Boolean(readSession().refreshToken));

  useEffect(() => {
    localStorage.setItem('youcare-session', JSON.stringify(session));
  }, [session]);

  useEffect(() => {
    let active = true;
    async function restore() {
      if (!session.refreshToken) { setChecking(false); return; }
      try {
        let accessToken = session.accessToken;
        let profile;
        if (accessToken) {
          try {
            profile = await request('/api/usuarios/me', { headers: { Authorization: `Bearer ${accessToken}` } });
          } catch {
            accessToken = '';
          }
        }
        if (!accessToken) {
          const refreshed = await request('/api/auth/refresh-token', {
            method: 'POST', body: JSON.stringify({ refreshToken: session.refreshToken }),
          });
          accessToken = refreshed.accessToken;
          profile = await request('/api/usuarios/me', { headers: { Authorization: `Bearer ${accessToken}` } });
        }
        if (active) setSession({ ...session, accessToken, user: { ...session.user, ...profile.user } });
      } catch {
        if (active) setSession(emptySession);
      } finally { if (active) setChecking(false); }
    }
    restore();
    return () => { active = false; };
  // Restore once on app startup; session changes are handled by sign-in/out actions.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (checking) return <main className="loading-screen"><div className="brand-mark"><span /></div><p>Preparando tu espacio…</p></main>;
  if (!session.accessToken || !session.user) {
    return <AuthScreen onAuthenticated={(data) => setSession(data)} />;
  }
  return <Dashboard session={session} onLogout={() => setSession(emptySession)} />;
}

function Brand({ light = false }) {
  return <div className={`brand ${light ? 'brand-light' : ''}`}><span className="brand-mark" aria-hidden="true"><i/><i/><i/><i/><i/><i/></span><span>Youcare</span></div>;
}

function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState('login');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [values, setValues] = useState({ nombre: '', email: '', password: '' });
  const register = mode === 'register';
  const submit = async (event) => {
    event.preventDefault(); setError(''); setBusy(true);
    try {
      const data = await request(`/api/auth/${register ? 'register' : 'login'}`, {
        method: 'POST', body: JSON.stringify(values),
      });
      onAuthenticated({ accessToken: data.accessToken, refreshToken: data.refreshToken, user: data.user });
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  return <main className="auth-page">
    <section className="auth-story">
      <div className="story-top"><Brand light/><span className="secure-label"><ShieldCheck size={16}/> Acceso seguro</span></div>
      <div className="story-copy">
        <div className="eyebrow"><span className="eyebrow-dot"/> CUIDADO QUE CONECTA</div>
        <h1>La salud de tus pacientes, <em>en buenas manos.</em></h1>
        <p>Un espacio claro para organizar tu práctica y dedicar más tiempo a lo que importa: las personas.</p>
        <div className="story-stat"><div className="avatar-stack"><span>EM</span><span>JL</span><span>MR</span><span>+</span></div><span><b>Tu clínica, más cerca</b><small>Gestión sencilla. Atención humana.</small></span></div>
      </div>
      <div className="story-foot"><span>© 2026 Youcare</span><span>Privacidad · Ayuda</span></div>
      <div className="story-orb orb-one"/><div className="story-orb orb-two"/>
    </section>
    <section className="auth-panel">
      <div className="mobile-brand"><Brand/></div>
      <div className="auth-card">
        <div className="auth-icon"><Stethoscope size={22}/></div>
        <p className="auth-kicker">{register ? 'COMIENZA CON YOUCARE' : 'BIENVENIDO DE NUEVO'}</p>
        <h2>{register ? 'Crea tu cuenta' : 'Inicia sesión'}</h2>
        <p className="auth-subtitle">{register ? 'Configura tu espacio de atención en unos pasos.' : 'Ingresa tus datos para acceder a tu espacio clínico.'}</p>
        <form onSubmit={submit} className="auth-form">
          {register && <label>Nombre completo<div className="input-wrap"><UserRound size={18}/><input required autoComplete="name" minLength="2" value={values.nombre} onChange={(e) => setValues({ ...values, nombre: e.target.value })} placeholder="Ej. María Rodríguez"/></div></label>}
          <label>Correo electrónico<div className="input-wrap"><span className="input-at">@</span><input required type="email" autoComplete="email" value={values.email} onChange={(e) => setValues({ ...values, email: e.target.value })} placeholder="tu@clinica.com"/></div></label>
          <label>Contraseña<div className="input-wrap"><ShieldCheck size={18}/><input required type={showPassword ? 'text' : 'password'} autoComplete={register ? 'new-password' : 'current-password'} minLength={register ? 8 : undefined} value={values.password} onChange={(e) => setValues({ ...values, password: e.target.value })} placeholder={register ? 'Mínimo 8 caracteres' : 'Ingresa tu contraseña'}/><button className="reveal-button" type="button" aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={18}/> : <Eye size={18}/>}</button></div></label>
          {error && <div className="form-error" role="alert">{error}</div>}
          <button className="primary-button auth-submit" disabled={busy} type="submit">{busy ? <span className="spinner"/> : register ? 'Crear cuenta' : 'Iniciar sesión'}<ArrowRight size={18}/></button>
        </form>
        <div className="auth-switch">{register ? '¿Ya tienes una cuenta?' : '¿Aún no tienes una cuenta?'} <button type="button" onClick={() => { setMode(register ? 'login' : 'register'); setError(''); }}> {register ? 'Inicia sesión' : 'Crear cuenta'}</button></div>
        <div className="auth-assurance"><ShieldCheck size={15}/> Tus datos se transmiten de forma segura</div>
      </div>
      <div className="auth-bottom"><a href="mailto:soporte@youcare.app">¿Necesitas ayuda?</a><span>Hecho para cuidar mejor <span className="heart">♥</span></span></div>
    </section>
  </main>;
}

const appointments = [
  { day: 0, start: 9, duration: 1, title: 'Control pediátrico', patient: 'Sofía Andrade', tone: 'violet' },
  { day: 1, start: 10, duration: 1, title: 'Consulta general', patient: 'Mateo Silva', tone: 'green' },
  { day: 2, start: 8, duration: 1, title: 'Chequeo infantil', patient: 'Valentina Cruz', tone: 'yellow' },
  { day: 2, start: 10, duration: 2, title: 'Control cardiológico', patient: 'Daniela López', tone: 'green' },
  { day: 2, start: 12, duration: 1, title: 'Revisión dental', patient: 'Lucas Pérez', tone: 'rose' },
  { day: 3, start: 9, duration: 2, title: 'Consulta de seguimiento', patient: 'Camila Torres', tone: 'blue' },
  { day: 5, start: 8, duration: 1, title: 'Chequeo anual', patient: 'Andrés Mora', tone: 'sky' },
  { day: 1, start: 13, duration: 1, title: 'Consulta de rutina', patient: 'Elena Ruiz', tone: 'yellow' },
  { day: 4, start: 12, duration: 1, title: 'Control pediátrico', patient: 'Martín Vega', tone: 'violet' },
];
const doctors = [
  { initials: 'EJ', name: 'Dra. Emily Johnson', specialty: 'Pediatría', tone: 'coral', time: '10:00 – 11:00' },
  { initials: 'ML', name: 'Dr. Michael Lee', specialty: 'Dermatología', tone: 'mint', time: '11:00 – 12:00' },
  { initials: 'AS', name: 'Dra. Ana Silva', specialty: 'Cardiología', tone: 'lilac', time: '12:30 – 13:15' },
];
const weekdays = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const hours = [8, 9, 10, 11, 12, 13, 14];

function Dashboard({ session, onLogout }) {
  const [date, setDate] = useState(new Date(2026, 9, 12));
  const [selectedDay, setSelectedDay] = useState(12);
  const [view, setView] = useState('Semana');
  const [query, setQuery] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const monthName = new Intl.DateTimeFormat('es', { month: 'long', year: 'numeric' }).format(date);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const day = new Date(date); day.setDate(date.getDate() - ((date.getDay() + 6) % 7) + i); return day;
  }), [date]);
  const visibleAppointments = appointments.filter((item) => `${item.title} ${item.patient}`.toLowerCase().includes(query.toLowerCase()));
  const changeWeek = (amount) => setDate((old) => new Date(old.getFullYear(), old.getMonth(), old.getDate() + amount * 7));

  return <main className="dashboard-shell">
    <header className="topbar"><button className="mobile-menu icon-button" aria-label="Abrir navegación" onClick={() => setMobileNav(!mobileNav)}><Menu/></button><Brand/><nav className={mobileNav ? 'main-nav nav-open' : 'main-nav'} aria-label="Navegación principal"><button><LayoutDashboard size={17}/>Inicio</button><button><Users size={17}/>Pacientes</button><button className="active"><CalendarDays size={17}/>Citas</button><button><Activity size={17}/>Reportes</button></nav><div className="top-actions"><button className="icon-button" aria-label="Configuración"><Settings/></button><button className="icon-button notification-button" aria-label="Notificaciones"><Bell/><i/></button><button className="profile-button" aria-label="Cerrar sesión" onClick={onLogout}><span className="profile-avatar">{session.user.nombre?.slice(0, 1).toUpperCase()}</span><span className="profile-name">{session.user.nombre?.split(' ')[0]}</span><LogOut size={15}/></button></div></header>
    <div className="page-heading"><div><p className="breadcrumb">Espacio clínico <span>/</span> Agenda</p><h1>Agenda de citas</h1><p className="heading-caption">Una semana organizada para cuidar mejor.</p></div><button className="primary-button new-appointment" onClick={() => setShowNew(true)}><CalendarPlus size={18}/>Nueva cita</button></div>
    <section className="toolbar" aria-label="Herramientas de agenda"><div className="toolbar-left"><button className="soft-button"><Filter size={17}/>Filtros<span className="filter-count">2</span></button><button className="soft-button"><CalendarDays size={17}/>{view}<ChevronDown size={15}/></button><button className="soft-button download-button" onClick={() => window.print()}><ArrowDownToLine size={17}/>Exportar agenda</button></div><div className="toolbar-right">{showSearch && <input autoFocus className="search-input" aria-label="Buscar citas" placeholder="Buscar paciente…" value={query} onChange={(e) => setQuery(e.target.value)}/>}<button className="icon-button" aria-label="Buscar citas" onClick={() => setShowSearch(!showSearch)}><Search/></button><button className="soft-button support-button"><ShieldCheck size={17}/>Ayuda</button><button className="soft-button layout-button"><LayoutDashboard size={17}/>Vista</button></div></section>
    <section className="workspace">
      <aside className="sidebar"><div className="mini-calendar"><div className="mini-calendar-heading"><h2>{new Intl.DateTimeFormat('es', { month: 'long', year: 'numeric' }).format(date)}</h2><div><button className="mini-nav" aria-label="Mes anterior" onClick={() => setDate(new Date(date.getFullYear(), date.getMonth() - 1, 1))}><ChevronLeft size={16}/></button><button className="mini-nav" aria-label="Mes siguiente" onClick={() => setDate(new Date(date.getFullYear(), date.getMonth() + 1, 1))}><ChevronRight size={16}/></button></div></div><div className="mini-grid">{weekdays.map((d) => <span className="mini-weekday" key={d}>{d[0]}</span>)}{Array.from({ length: new Date(date.getFullYear(), date.getMonth(), 1).getDay() ? (new Date(date.getFullYear(), date.getMonth(), 1).getDay() + 6) % 7 : 0 }, (_, i) => <span key={`blank-${i}`}/>)}{Array.from({ length: new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate() }, (_, i) => <button key={i} className={`mini-day ${selectedDay === i + 1 ? 'selected' : ''}`} onClick={() => { setSelectedDay(i + 1); const next = new Date(date); next.setDate(i + 1); setDate(next); }}>{i + 1}</button>)}</div></div>
        <div className="doctor-section"><div className="section-title"><div><p className="section-eyebrow">EQUIPO CLÍNICO</p><h2>Próximas consultas</h2></div><button className="icon-button compact" aria-label="Más opciones"><MoreHorizontal/></button></div><div className="doctor-list">{doctors.map((doctor) => <article className="doctor-row" key={doctor.name}><span className={`doctor-avatar ${doctor.tone}`}>{doctor.initials}</span><div className="doctor-info"><b>{doctor.name}</b><span>{doctor.specialty}</span></div><span className="doctor-time"><Clock3 size={14}/>{doctor.time}</span></article>)}</div><button className="outline-button see-team" onClick={() => setView(view === 'Semana' ? 'Día' : 'Semana')}>Ver equipo completo<ArrowRight size={16}/></button></div>
        <div className="sidebar-note"><span className="note-icon"><Check size={16}/></span><span><b>Todo bajo control</b><small>Tu agenda está sincronizada.</small></span></div>
      </aside>
      <div className="calendar-panel"><div className="calendar-header"><div className="calendar-title"><div className="calendar-title-icon"><CalendarDays size={19}/></div><div><h2>Calendario de citas</h2><span>Horario local · GMT−5</span></div></div><div className="calendar-controls"><strong>{monthName}</strong><button className="today-button" onClick={() => { setDate(new Date(2026, 9, 12)); setSelectedDay(12); }}>Hoy</button><button className="mini-nav" aria-label="Semana anterior" onClick={() => changeWeek(-1)}><ChevronLeft size={17}/></button><button className="mini-nav" aria-label="Semana siguiente" onClick={() => changeWeek(1)}><ChevronRight size={17}/></button></div><div className="calendar-legend"><span><i className="legend-dot dot-blue"/>Confirmada</span><span><i className="legend-dot dot-green"/>Seguimiento</span></div></div>
        <div className="calendar-scroll"><div className="calendar-grid"><div className="time-corner">GMT−5</div>{days.map((day, i) => <div className={`day-heading ${day.getDate() === selectedDay ? 'day-current' : ''}`} key={i}><span>{weekdays[i]}</span><b>{day.getDate()}</b></div>)}{hours.map((hour) => <div className="calendar-row" key={hour}><div className="time-label">{hour === 12 ? '12' : hour > 12 ? hour - 12 : hour}:00 <small>{hour >= 12 ? 'PM' : 'AM'}</small></div>{days.map((day, i) => <div className="calendar-cell" key={i}><span className="mobile-day-label">{weekdays[i]} {day.getDate()}</span>{visibleAppointments.filter((a) => a.day === i && a.start === hour).map((a, j) => <article key={`${a.title}-${j}`} className={`appointment-card ${a.tone}`} style={{ height: `calc(${a.duration} * 76px - 10px)` }}><b>{a.title}</b><span>{a.patient}</span><small>{String(a.start % 12 || 12).padStart(2, '0')}:00 – {String((a.start + a.duration) % 12 || 12).padStart(2, '0')}:00 {a.start >= 12 ? 'PM' : 'AM'}</small></article>)}</div>)}</div>)}</div></div><div className="calendar-foot"><span><i className="sync-dot"/>Agenda de demostración · conectada a tu espacio</span><button className="soft-button small-soft" onClick={() => setView(view === 'Semana' ? 'Día' : 'Semana')}>Cambiar vista <ChevronDown size={14}/></button></div>
      </div>
    </section>
    <footer className="dashboard-footer"><span>YOUCARE <i>·</i> ATENCIÓN CON CALMA</span><span>Sesión iniciada como {session.user.email}</span></footer>
    {showNew && <div className="modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setShowNew(false); }}><section className="new-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-heading"><div><span className="section-eyebrow">AGENDA CLÍNICA</span><h2 id="modal-title">Nueva cita</h2></div><button className="icon-button" onClick={() => setShowNew(false)} aria-label="Cerrar"><X/></button></div><p className="modal-notice"><Activity size={18}/> La agenda visual es una maqueta. El backend aún no ofrece operaciones para guardar citas.</p><label>Nombre del paciente<input placeholder="Nombre completo"/></label><label>Motivo de consulta<input placeholder="Ej. Control de rutina"/></label><div className="modal-fields"><label>Fecha<input type="date" defaultValue="2026-10-12"/></label><label>Hora<input type="time" defaultValue="09:00"/></label></div><div className="modal-actions"><button className="soft-button" onClick={() => setShowNew(false)}>Cerrar</button><button className="primary-button" onClick={() => setShowNew(false)}>Entendido</button></div></section></div>}
  </main>;
}

export default App;
