import { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSocket } from '../../shared/hooks/useSocket';
import { useLocalName } from '../../shared/hooks/useLocalName';
import { hasConsent, acceptConsent, rejectConsent } from '../../shared/config/consent';
import ConsentModal from '../../shared/components/ConsentModal';
import NameModal from '../../shared/components/NameModal';
import DailyHome from './components/DailyHome';
import DailyRoom from './components/DailyRoom';
import { createLeaderToken, generateRoomCode, getLeaderToken, isRoomCode } from '../../shared/roomCode';

function DailyApp({ darkMode, toggleDarkMode }) {
  const navigate = useNavigate();
  const socket = useSocket('/daily');
  const { name: userName, setName: setUserName } = useLocalName('daily');

  const [consent, setConsent] = useState(() => hasConsent());
  const [sessionId, setSessionId] = useState('');
  const [sessionName, setSessionName] = useState('');
  const [isLeader, setIsLeader] = useState(false);
  const [inSession, setInSession] = useState(false);

  // Capture the ?session= param once at mount (before any URL changes)
  const pendingJoinCode = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    const code = (params.get('session') || '').toUpperCase();
    return isRoomCode(code) ? code : '';
  }, []);

  // Track whether we've already attempted the auto-join
  const autoJoinAttempted = useRef(false);

  // Auto-join when userName is available and a pending session code exists
  useEffect(() => {
    if (!pendingJoinCode || inSession || !userName || autoJoinAttempted.current) return;
    autoJoinAttempted.current = true;

    const check = () => {
      socket.emit('check-session', { sessionId: pendingJoinCode }, ({ exists }) => {
        if (exists) {
          setSessionId(pendingJoinCode);
          setIsLeader(!!getLeaderToken('daily', pendingJoinCode));
          setInSession(true);
          window.history.replaceState({}, '', '/daily');
        }
      });
    };

    if (socket.connected) check();
    else socket.once('connect', check);
  }, [userName, inSession, socket, pendingJoinCode]);

  const handleAccept = () => { acceptConsent(); setConsent(true); };

  const handleCreate = (name) => {
    const code = generateRoomCode();
    createLeaderToken('daily', code);
    setSessionName(name);
    setSessionId(code);
    setIsLeader(true);
    setInSession(true);
  };

  const handleJoin = (code) => {
    return new Promise((resolve) => {
      const check = () => {
        socket.emit('check-session', { sessionId: code }, ({ exists, rateLimited }) => {
          if (exists) {
            setSessionId(code);
            setIsLeader(!!getLeaderToken('daily', code));
            setInSession(true);
          }
          resolve(rateLimited ? 'rate-limited' : exists);
        });
      };
      if (socket.connected) check();
      else socket.once('connect', check);
    });
  };

  const handleLeave = () => {
    if (sessionId) socket.emit('leave-session', { sessionId });
    setInSession(false);
    setSessionId('');
    setIsLeader(false);
    setSessionName('');
  };

  if (!consent) return <ConsentModal onAccept={handleAccept} onReject={rejectConsent} />;
  if (!userName) return <NameModal onContinue={setUserName} appLabel="1Daily" />;

  if (inSession) {
    return (
      <DailyRoom
        socket={socket}
        userName={userName}
        sessionId={sessionId}
        sessionName={sessionName}
        isLeader={isLeader}
        onLeave={handleLeave}
        darkMode={darkMode}
        toggleDarkMode={toggleDarkMode}
      />
    );
  }

  return (
    <DailyHome
      userName={userName}
      onCreateSession={handleCreate}
      onJoinSession={handleJoin}
      pendingCode={pendingJoinCode}
      darkMode={darkMode}
      toggleDarkMode={toggleDarkMode}
      onGoHub={() => navigate('/')}
    />
  );
}

export default DailyApp;
