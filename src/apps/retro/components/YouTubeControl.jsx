import { useState, useRef, useEffect } from 'react';

function YouTubeControl({ socket, roomId, url, isLeader }) {
  const [youtubeUrl, setYoutubeUrl] = useState(url || '');
  const [showInput, setShowInput] = useState(false);
  const [volume, setVolume] = useState(0.5);
  const [isMuted, setIsMuted] = useState(false);
  const [videoTitle, setVideoTitle] = useState('');
  const [isPlaying, setIsPlaying] = useState(false);
  const playerRef = useRef(null);
  const playerDivRef = useRef(null);

  useEffect(() => {
    if (!window.YT) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      document.getElementsByTagName('script')[0].parentNode.insertBefore(tag, document.getElementsByTagName('script')[0]);
    }
    window.onYouTubeIframeAPIReady = () => {};
  }, []);

  const getYouTubeId = (url) => {
    if (!url) return null;
    const match = url.match(/^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/);
    return match && match[2].length === 11 ? match[2] : null;
  };

  const youtubeId = getYouTubeId(youtubeUrl || url);

  useEffect(() => { if (url && url !== youtubeUrl) setYoutubeUrl(url); }, [url]);

  useEffect(() => {
    if (isLeader) return;
    const handlePlay = () => { try { playerRef.current?.playVideo(); setIsPlaying(true); } catch(e) {} };
    const handlePause = () => { try { playerRef.current?.pauseVideo(); setIsPlaying(false); } catch(e) {} };
    socket.on('youtube-play-command', handlePlay);
    socket.on('youtube-pause-command', handlePause);
    return () => { socket.off('youtube-play-command', handlePlay); socket.off('youtube-pause-command', handlePause); };
  }, [socket, isLeader]);

  useEffect(() => {
    if (!youtubeId) { try { playerRef.current?.stopVideo(); } catch(e) {} return; }
    let isMounted = true;
    let checkInterval = null;

    const initPlayer = () => {
      const waitForDiv = (attempts = 0) => {
        if (!isMounted) return;
        if (attempts > 50) return;
        if (!playerDivRef.current) { setTimeout(() => waitForDiv(attempts + 1), 100); return; }

        if (playerRef.current?.loadVideoById) {
          try { playerRef.current.loadVideoById(youtubeId); setIsPlaying(false); return; } catch(e) { playerRef.current = null; }
        }

        if (window.YT?.Player && playerDivRef.current && !playerRef.current) {
          try {
            playerRef.current = new window.YT.Player(playerDivRef.current, {
              videoId: youtubeId,
              playerVars: { autoplay: 1, controls: 0, modestbranding: 1, rel: 0, iv_load_policy: 3, playsinline: 1, enablejsapi: 1 },
              events: {
                onReady: (event) => {
                  if (!isMounted) return;
                  try { event.target.setVolume(50); } catch(e) {}
                  setTimeout(() => {
                    if (!isMounted || !playerRef.current) return;
                    try { event.target.playVideo(); if (isLeader) socket.emit('youtube-play', { roomId }); } catch(e) {}
                  }, isLeader ? 1500 : 1800);
                  if (isMuted) { try { event.target.mute(); } catch(e) {} }
                },
                onStateChange: (event) => { if (isMounted) setIsPlaying(event.data === 1); },
                onError: (event) => {
                  if (!isMounted) return;
                  if (event.data === 150 || event.data === 101) setVideoTitle('⚠️ Video no disponible');
                  else if (event.data === 100) setVideoTitle('⚠️ Video no encontrado');
                }
              }
            });
          } catch(e) { console.error('Error init player:', e); }
        }
      };
      waitForDiv(0);
    };

    if (window.YT?.Player) { initPlayer(); }
    else {
      checkInterval = setInterval(() => { if (window.YT?.Player && isMounted) { clearInterval(checkInterval); initPlayer(); } }, 100);
      setTimeout(() => { if (checkInterval) clearInterval(checkInterval); }, 10000);
    }

    return () => {
      isMounted = false;
      if (checkInterval) clearInterval(checkInterval);
    };
  }, [youtubeId, isMuted]);

  useEffect(() => {
    if (!playerRef.current?.setVolume) return;
    try { if (isMuted) playerRef.current.mute(); else { playerRef.current.unMute(); playerRef.current.setVolume(volume * 100); } } catch(e) {}
  }, [volume, isMuted]);

  useEffect(() => {
    if (!youtubeId || videoTitle) return;
    fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${youtubeId}&format=json`)
      .then(r => r.json()).then(d => setVideoTitle(d.title || 'Video de YouTube')).catch(() => setVideoTitle('Video de YouTube'));
  }, [youtubeId]);

  const handleSetUrl = () => { if (youtubeUrl.trim()) { socket.emit('update-youtube-url', { roomId, url: youtubeUrl.trim() }); setShowInput(false); } };

  const togglePlay = () => {
    if (!playerRef.current) return;
    try {
      if (isPlaying) { playerRef.current.pauseVideo(); setIsPlaying(false); if (isLeader) socket.emit('youtube-pause', { roomId }); }
      else { playerRef.current.playVideo(); setIsPlaying(true); if (isLeader) socket.emit('youtube-play', { roomId }); }
    } catch(e) { try { playerRef.current.playVideo(); setIsPlaying(true); if (isLeader) socket.emit('youtube-play', { roomId }); } catch(err) {} }
  };

  const configBtn = (
    <button onClick={() => setShowInput(true)} className="px-5 py-2.5 bg-gradient-to-r from-purple-500 to-purple-600 text-white rounded-2xl hover:from-purple-600 hover:to-purple-700 transition-all duration-200 font-semibold shadow-soft whitespace-nowrap">
      🎵 {youtubeId ? 'Nueva Canción' : 'Agregar Video'}
    </button>
  );

  const inputPanel = (
    <div className="flex items-center gap-2 bg-white dark:bg-gray-800 rounded-2xl px-4 py-2 shadow-soft border border-gray-200 dark:border-gray-700">
      <input type="text" value={youtubeUrl} onChange={(e) => setYoutubeUrl(e.target.value)} placeholder="URL de YouTube"
        className="px-4 py-2 border-2 border-gray-200 dark:border-gray-600 rounded-xl focus:ring-2 focus:ring-purple-500 w-64 text-gray-800 dark:text-gray-100 bg-white dark:bg-gray-700 placeholder-gray-400 transition-all duration-200"
        autoFocus />
      <button onClick={handleSetUrl} className="px-4 py-2 bg-gradient-to-r from-purple-500 to-purple-600 text-white rounded-xl hover:from-purple-600 hover:to-purple-700 transition-all duration-200 font-semibold text-sm">OK</button>
      <button onClick={() => { setShowInput(false); setYoutubeUrl(url || ''); }} className="px-3 py-2 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-xl text-sm font-semibold">✕</button>
    </div>
  );

  const volumeControls = (compact = false) => (
    <>
      <button onClick={togglePlay} className={`${compact ? 'px-2 py-1.5 text-xs' : 'px-4 py-2 text-sm'} bg-gradient-to-r from-purple-500 to-purple-600 text-white rounded-xl hover:from-purple-600 hover:to-purple-700 transition-all duration-200 font-semibold shadow-soft`}>
        {isPlaying ? (compact ? '⏸️' : '⏸️ Pausar') : (compact ? '▶️' : '▶️ Reproducir')}
      </button>
      <button onClick={() => setIsMuted(!isMuted)} className={`${compact ? 'px-2 py-1.5' : 'px-3 py-2'} bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-xl hover:bg-gray-300 dark:hover:bg-gray-600 transition-all duration-200 shadow-soft`}>
        {isMuted ? '🔇' : '🔊'}
      </button>
      <input type="range" min="0" max="100" step="5" value={isMuted ? 0 : volume * 100} onChange={(e) => { const v = parseFloat(e.target.value) / 100; setVolume(v); setIsMuted(v === 0); }} className={`${compact ? 'w-16' : 'w-24'} accent-purple-600`} />
      <span className="text-xs text-gray-700 dark:text-gray-300 w-8 font-bold">{Math.round(volume * 100)}%</span>
    </>
  );

  let content = null;
  if (isLeader && !youtubeId && !showInput) content = <div className="flex items-center gap-2">{configBtn}</div>;
  else if (isLeader && !youtubeId && showInput) content = inputPanel;
  else if (isLeader && youtubeId && !showInput) content = (
    <div className="flex items-center gap-2">
      {configBtn}
      <div className="bg-gradient-to-r from-purple-50 to-pink-50 dark:from-purple-900/30 dark:to-pink-900/30 px-3 py-2 rounded-2xl border border-purple-200 dark:border-purple-800 shadow-soft flex items-center gap-2">
        <span className="text-xs font-bold text-purple-700 dark:text-purple-300">🎵</span>
        <span className="text-xs text-gray-800 dark:text-gray-200 truncate font-medium max-w-[150px]">{videoTitle || 'Cargando...'}</span>
        {volumeControls(true)}
      </div>
    </div>
  );
  else if (isLeader && showInput) content = inputPanel;
  else if (youtubeId) content = (
    <div className="bg-gradient-to-r from-purple-50 to-pink-50 dark:from-purple-900/30 dark:to-pink-900/30 p-4 rounded-2xl border border-purple-200 dark:border-purple-800 shadow-soft">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2 flex-1">
          <span className="text-sm font-bold text-purple-700 dark:text-purple-300">🎵</span>
          <span className="text-sm text-gray-800 dark:text-gray-200 truncate font-medium">{videoTitle || 'Cargando...'}</span>
        </div>
        <a href={`https://www.youtube.com/watch?v=${youtubeId}`} target="_blank" rel="noopener noreferrer" className="text-xs text-purple-600 hover:text-purple-700 font-semibold ml-2 underline">Ver en YouTube</a>
      </div>
      <div className="flex items-center gap-2">{volumeControls(false)}</div>
    </div>
  );

  return (
    <>
      {content}
      <div ref={playerDivRef} style={{ position: 'fixed', top: '-1000px', left: '-1000px', width: '320px', height: '180px', zIndex: -1, pointerEvents: 'none', visibility: 'hidden' }} />
    </>
  );
}

export default YouTubeControl;
