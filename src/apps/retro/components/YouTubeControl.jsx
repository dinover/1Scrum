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

  // ── Shared sub-components ──────────────────────────────────────────────────

  const inputPanel = (
    <div className="flex items-center gap-2 bg-white dark:bg-gray-800 rounded-xl px-3 py-1.5 shadow-soft border border-gray-200 dark:border-gray-700">
      <input type="text" value={youtubeUrl} onChange={(e) => setYoutubeUrl(e.target.value)} placeholder="URL de YouTube"
        className="px-2 py-1 text-xs border border-gray-200 dark:border-gray-600 rounded-lg focus:ring-1 focus:ring-purple-500 w-48 text-gray-800 dark:text-gray-100 bg-white dark:bg-gray-700 placeholder-gray-400 transition-all duration-200"
        autoFocus />
      <button onClick={handleSetUrl} className="px-2 py-1 bg-purple-500 hover:bg-purple-600 text-white rounded-lg text-xs font-semibold transition-colors">OK</button>
      <button onClick={() => { setShowInput(false); setYoutubeUrl(url || ''); }} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 text-xs font-bold transition-colors">✕</button>
    </div>
  );

  const volumeSlider = (isSmall = false) => (
    <>
      <button onClick={togglePlay}
        className={`${isSmall ? 'px-2 py-1 text-xs' : 'px-3 py-1.5 text-sm'} bg-purple-500 hover:bg-purple-600 text-white rounded-lg font-semibold transition-colors`}>
        {isPlaying ? '⏸️' : '▶️'}
      </button>
      <button onClick={() => setIsMuted(!isMuted)}
        className={`${isSmall ? 'px-1.5 py-1' : 'px-2 py-1.5'} bg-gray-200 dark:bg-gray-600 text-gray-700 dark:text-gray-200 rounded-lg hover:bg-gray-300 dark:hover:bg-gray-500 transition-colors text-xs`}>
        {isMuted ? '🔇' : '🔊'}
      </button>
      <input type="range" min="0" max="100" step="5"
        value={isMuted ? 0 : volume * 100}
        onChange={(e) => { const v = parseFloat(e.target.value) / 100; setVolume(v); setIsMuted(v === 0); }}
        className={`${isSmall ? 'w-14' : 'w-20'} accent-purple-600`} />
    </>
  );

  // ── Render logic ───────────────────────────────────────────────────────────

  let content = null;

  if (showInput) {
    // URL input panel — same regardless of compact
    content = inputPanel;
  } else if (isLeader && !youtubeId) {
    // No video yet — show "Agregar" button
    content = (
      <button onClick={() => setShowInput(true)}
        className="px-3 py-1.5 bg-gray-100 dark:bg-gray-700 hover:bg-purple-50 dark:hover:bg-purple-900/30 text-gray-700 dark:text-gray-200 hover:text-purple-700 dark:hover:text-purple-300 border border-gray-200 dark:border-gray-600 hover:border-purple-300 dark:hover:border-purple-700 rounded-xl text-xs font-semibold transition-all duration-200">
        🎵 Música
      </button>
    );
  } else if (isLeader && youtubeId) {
    // Leader with video — compact pill with controls
    content = (
      <div className="flex items-center gap-1.5 px-2 py-1 bg-purple-50 dark:bg-purple-900/30 border border-purple-200 dark:border-purple-800 rounded-xl">
        <span className="text-xs font-semibold text-purple-700 dark:text-purple-300 max-w-[100px] truncate hidden sm:block">
          🎵 {videoTitle || '...'}
        </span>
        <span className="text-xs text-purple-700 dark:text-purple-300 sm:hidden">🎵</span>
        {volumeSlider(true)}
        <button onClick={() => setShowInput(true)}
          className="px-1.5 py-1 text-purple-400 hover:text-purple-600 dark:hover:text-purple-300 text-xs transition-colors" title="Cambiar canción">
          ✎
        </button>
      </div>
    );
  } else if (youtubeId) {
    // Member with video — compact pill
    content = (
      <div className="flex items-center gap-1.5 px-2 py-1 bg-purple-50 dark:bg-purple-900/30 border border-purple-200 dark:border-purple-800 rounded-xl">
        <span className="text-xs text-purple-700 dark:text-purple-300 hidden sm:block max-w-[80px] truncate">
          🎵 {videoTitle || '...'}
        </span>
        <span className="text-xs text-purple-700 dark:text-purple-300 sm:hidden">🎵</span>
        {volumeSlider(true)}
      </div>
    );
  }

  return (
    <>
      {content}
      <div ref={playerDivRef} style={{ position: 'fixed', top: '-1000px', left: '-1000px', width: '320px', height: '180px', zIndex: -1, pointerEvents: 'none', visibility: 'hidden' }} />
    </>
  );
}

export default YouTubeControl;
