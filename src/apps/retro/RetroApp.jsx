import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSocket } from '../../shared/hooks/useSocket';
import { useLocalName } from '../../shared/hooks/useLocalName';
import { hasConsent, acceptConsent, rejectConsent } from '../../shared/config/consent';
import ConsentModal from '../../shared/components/ConsentModal';
import NameModal from '../../shared/components/NameModal';
import RetroHome from './components/RetroHome';
import RetroRoom from './components/RetroRoom';
import { createLeaderToken, generateRoomCode, getLeaderToken, isRoomCode } from '../../shared/roomCode';

function RetroApp({ darkMode, toggleDarkMode }) {
  const navigate = useNavigate();
  const socket = useSocket('/retro');
  const { name: userName, setName: setUserName } = useLocalName('retro');

  const [consent, setConsent] = useState(() => hasConsent());
  const [roomId, setRoomId] = useState('');
  const [retroName, setRetroName] = useState('');
  const [isLeader, setIsLeader] = useState(false);
  const [inRoom, setInRoom] = useState(false);

  // Handle ?room= deep link
  useEffect(() => {
    if (inRoom || !userName) return;
    const params = new URLSearchParams(window.location.search);
    const roomParam = (params.get('room') || '').toUpperCase();
    if (!isRoomCode(roomParam)) return;

    const check = () => {
      socket.emit('check-room', { roomId: roomParam }, ({ exists }) => {
        if (exists) {
          setRoomId(roomParam);
          setIsLeader(!!getLeaderToken('retro', roomParam));
          setInRoom(true);
          window.history.replaceState({}, '', '/retro');
        }
      });
    };

    if (socket.connected) check();
    else socket.once('connect', check);
  }, [userName, inRoom, socket]);

  const handleAccept = () => { acceptConsent(); setConsent(true); };

  const handleCreate = (name, styleId = 'classic') => {
    const code = generateRoomCode();
    createLeaderToken('retro', code);
    setRetroName(name);
    setRoomId(code);
    setIsLeader(true);
    localStorage.setItem('1scrum_retro_pendingStyle', styleId);
    setInRoom(true);
  };

  const handleJoin = (code) => {
    return new Promise((resolve) => {
      const check = () => {
        socket.emit('check-room', { roomId: code }, ({ exists, rateLimited }) => {
          if (exists) {
            setRoomId(code);
            setIsLeader(!!getLeaderToken('retro', code));
            setInRoom(true);
          }
          resolve(rateLimited ? 'rate-limited' : exists);
        });
      };
      if (socket.connected) check();
      else socket.once('connect', check);
    });
  };

  const handleLeave = () => {
    if (roomId) socket.emit('leave-room', { roomId });
    setInRoom(false);
    setRoomId('');
    setIsLeader(false);
    setRetroName('');
  };

  if (!consent) return <ConsentModal onAccept={handleAccept} onReject={rejectConsent} />;
  if (!userName) return <NameModal onContinue={setUserName} appLabel="1Retro" />;

  if (inRoom) {
    return (
      <RetroRoom
        socket={socket}
        userName={userName}
        roomId={roomId}
        retroName={retroName}
        isLeader={isLeader}
        onLeave={handleLeave}
        darkMode={darkMode}
        toggleDarkMode={toggleDarkMode}
      />
    );
  }

  return (
    <RetroHome
      userName={userName}
      onCreateRetro={handleCreate}
      onJoinRetro={handleJoin}
      socket={socket}
      darkMode={darkMode}
      toggleDarkMode={toggleDarkMode}
      onGoHub={() => navigate('/')}
    />
  );
}

export default RetroApp;
