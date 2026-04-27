import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSocket } from '../../shared/hooks/useSocket';
import { useLocalName } from '../../shared/hooks/useLocalName';
import { hasConsent, acceptConsent, rejectConsent } from '../../shared/config/consent';
import ConsentModal from '../../shared/components/ConsentModal';
import NameModal from '../../shared/components/NameModal';
import PlanHome from './components/PlanHome';
import PlanRoom from './components/PlanRoom';

function PlanApp({ darkMode, toggleDarkMode }) {
  const navigate = useNavigate();
  const socket = useSocket('/plan');
  const { name: userName, setName: setUserName } = useLocalName('plan');

  const [consent, setConsent] = useState(() => hasConsent());
  const [sessionId, setSessionId] = useState('');
  const [sessionName, setSessionName] = useState('');
  const [isLeader, setIsLeader] = useState(false);
  const [inSession, setInSession] = useState(false);

  // Handle ?session= deep link — same pattern as RetroApp
  useEffect(() => {
    if (inSession || !userName) return;
    const params = new URLSearchParams(window.location.search);
    const sessionParam = params.get('session');
    if (!sessionParam) return;

    const check = () => {
      socket.emit('check-session', { sessionId: sessionParam }, ({ exists }) => {
        if (exists) {
          const savedLeader = localStorage.getItem(`1scrum_plan_leader_${sessionParam}`);
          setSessionId(sessionParam);
          setIsLeader(savedLeader === userName);
          setInSession(true);
          window.history.replaceState({}, '', '/plan');
        }
        // If session not found, stay on PlanHome so user sees the normal screen
      });
    };

    if (socket.connected) check();
    else socket.once('connect', check);
  }, [userName, inSession, socket]);

  const handleAccept = () => { acceptConsent(); setConsent(true); };

  const handleCreate = (name, deckType = 'fibonacci') => {
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    setSessionName(name);
    setSessionId(code);
    setIsLeader(true);
    localStorage.setItem('1scrum_plan_pendingDeck', deckType);
    // Persist leader identity so reconnect after page refresh works
    localStorage.setItem(`1scrum_plan_leader_${code}`, userName);
    setInSession(true);
  };

  const handleJoin = (code) => {
    return new Promise((resolve) => {
      const check = () => {
        socket.emit('check-session', { sessionId: code }, ({ exists }) => {
          if (exists) {
            const savedLeader = localStorage.getItem(`1scrum_plan_leader_${code}`);
            setSessionId(code);
            setIsLeader(savedLeader === userName);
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
  if (!userName) return <NameModal onContinue={setUserName} appLabel="1Plan" />;

  if (inSession) {
    return (
      <PlanRoom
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
    <PlanHome
      userName={userName}
      onCreateSession={handleCreate}
      onJoinSession={handleJoin}
      socket={socket}
      darkMode={darkMode}
      toggleDarkMode={toggleDarkMode}
      onGoHub={() => navigate('/')}
    />
  );
}

export default PlanApp;
