import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSocket } from '../../shared/hooks/useSocket';
import { useLocalName } from '../../shared/hooks/useLocalName';
import { hasConsent, acceptConsent, rejectConsent } from '../../shared/config/consent';
import ConsentModal from '../../shared/components/ConsentModal';
import NameModal from '../../shared/components/NameModal';
import DailyHome from './components/DailyHome';
import DailyRoom from './components/DailyRoom';

function DailyApp({ darkMode, toggleDarkMode }) {
  const navigate = useNavigate();
  const socket = useSocket('/daily');
  const { name: userName, setName: setUserName } = useLocalName('daily');

  const [consent, setConsent] = useState(() => hasConsent());
  const [sessionId, setSessionId] = useState('');
  const [sessionName, setSessionName] = useState('');
  const [isLeader, setIsLeader] = useState(false);
  const [inSession, setInSession] = useState(false);

  // Handle ?session= deep link
  useEffect(() => {
    if (inSession || !userName) return;
    const params = new URLSearchParams(window.location.search);
    const sessionParam = params.get('session');
    if (!sessionParam) return;

    const check = () => {
      socket.emit('check-session', { sessionId: sessionParam }, ({ exists }) => {
        if (exists) {
          setSessionId(sessionParam);
          setIsLeader(false);
          setInSession(true);
          window.history.replaceState({}, '', '/daily');
        }
      });
    };

    if (socket.connected) check();
    else socket.once('connect', check);
  }, [userName, inSession, socket]);

  const handleAccept = () => { acceptConsent(); setConsent(true); };

  const handleCreate = (name) => {
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    setSessionName(name);
    setSessionId(code);
    setIsLeader(true);
    setInSession(true);
  };

  const handleJoin = (code) => {
    return new Promise((resolve) => {
      const check = () => {
        socket.emit('check-session', { sessionId: code }, ({ exists }) => {
          if (exists) {
            setSessionId(code);
            setIsLeader(false);
            setInSession(true);
          }
          resolve(exists);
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
      darkMode={darkMode}
      toggleDarkMode={toggleDarkMode}
      onGoHub={() => navigate('/')}
    />
  );
}

export default DailyApp;
