document.addEventListener('DOMContentLoaded', function() {
    const uploadForm = document.getElementById('uploadForm');
    const uploadBtn = document.getElementById('uploadBtn');
    const progressContainer = document.getElementById('progressContainer');
    const progressBar = document.querySelector('.progress-bar');
    const progressText = document.createElement('p');
    progressContainer.appendChild(progressText);
    const resultCard = document.getElementById('resultCard');
    const instrumentList = document.getElementById('instrumentList');
    const mixingControls = document.getElementById('mixingControls');
    const mixBtn = document.getElementById('mixBtn');
    const mixedAudio = document.getElementById('mixedAudio');
    const historyTab = document.getElementById('history-tab');
    const historyList = document.getElementById('historyList');
    const historyLoading = document.getElementById('historyLoading');
    const historyEmpty = document.getElementById('historyEmpty');
    
    // 同時再生関連の要素
    const playAllBtn = document.getElementById('playAllBtn');
    const stopAllBtn = document.getElementById('stopAllBtn');
    const trackControls = document.getElementById('trackControls');
    const timelineContainer = document.querySelector('.timeline-container');
    const timeline = document.querySelector('.timeline');
    const timelineProgress = document.querySelector('.timeline-progress');
    const timeDisplay = document.querySelector('.time-display');
    
    let currentFileId = null;
    let instruments = [];
    let audioPlayers = {};
    let separatedFiles = [];
    
    // Web Audio API関連の変数
    let audioContext = null;
    let audioBuffers = {};
    let audioSources = {};
    let gainNodes = {};
    let analyserNodes = {};
    let isPlaying = false;
    let startTime = 0;
    let pausedAt = 0;
    let animationFrameId = null;
    let maxDuration = 0;
    let soloEnabled = false;
    
    // WebSocketの設定
    const socket = io();
    
    // WebSocketイベントリスナー
    socket.on('connect', function() {
        console.log('WebSocketに接続しました');
    });
    
    socket.on('status_update', function(data) {
        console.log('処理状況の更新:', data);
        updateProgressUI(data);
    });
    
    socket.on('processing_started', function(data) {
        console.log('処理が開始されました:', data);
    });
    
    socket.on('processing_complete', function(data) {
        console.log('処理が完了しました:', data);
        uploadBtn.disabled = false;
        
        if (data.success) {
            currentFileId = data.id;
            instruments = data.instruments;
            displayResults();
        }
    });
    
    socket.on('processing_error', function(data) {
        console.error('処理中にエラーが発生しました:', data);
        uploadBtn.disabled = false;
        progressContainer.style.display = 'none';
        alert('エラー: ' + data.error);
    });
    
    // 進捗状況UIの更新
    function updateProgressUI(data) {
        progressContainer.style.display = 'block';
        progressBar.style.width = data.progress + '%';
        progressText.textContent = `${data.current_step} (${data.progress}%)`;
        
        if (data.status === '完了') {
            progressBar.classList.add('bg-success');
        } else if (data.status === 'エラー') {
            progressBar.classList.add('bg-danger');
        } else {
            progressBar.classList.remove('bg-success', 'bg-danger');
        }
    }
    
    uploadForm.addEventListener('submit', function(e) {
        e.preventDefault();
        
        const fileInput = document.getElementById('audioFile');
        const file = fileInput.files[0];
        
        if (!file) {
            alert('ファイルを選択してください');
            return;
        }
        
        // ファイルサイズのチェック (50MB制限)
        if (file.size > 50 * 1024 * 1024) {
            alert('ファイルサイズが大きすぎます（最大50MB）');
            return;
        }
        
        // フォームデータの作成
        const formData = new FormData();
        formData.append('file', file);
        
        // UIの更新
        uploadBtn.disabled = true;
        progressContainer.style.display = 'block';
        progressBar.style.width = '0%';
        progressText.textContent = 'ファイルをアップロード中...';
        resultCard.style.display = 'none';
        
        // ファイルのアップロード
        fetch('/upload', {
            method: 'POST',
            body: formData
        })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                // 処理の開始をサーバーに通知
                socket.emit('start_processing', { id: data.id });
            } else {
                uploadBtn.disabled = false;
                progressContainer.style.display = 'none';
                alert('エラー: ' + data.error);
            }
        })
        .catch(error => {
            uploadBtn.disabled = false;
            progressContainer.style.display = 'none';
            alert('エラーが発生しました: ' + error);
        });
    });
    
    function displayResults() {
        // 以前の結果をクリア
        instrumentList.innerHTML = '';
        mixingControls.innerHTML = '';
        trackControls.innerHTML = '';
        mixedAudio.style.display = 'none';
        
        // オーディオコンテキストとバッファをリセット
        audioBuffers = {};
        audioSources = {};
        gainNodes = {};
        analyserNodes = {};
        isPlaying = false;
        startTime = 0;
        pausedAt = 0;
        
        // 楽器リストの表示
        instruments.forEach(instrument => {
            const instrumentDiv = document.createElement('div');
            instrumentDiv.className = 'instrument-item';
            
            const instrumentName = document.createElement('div');
            instrumentName.className = 'instrument-label';
            instrumentName.textContent = getInstrumentName(instrument);
            
            const audioPlayer = document.createElement('audio');
            audioPlayer.className = 'audio-player';
            audioPlayer.controls = true;
            audioPlayer.src = `/play/${currentFileId}/${instrument}`;
            audioPlayer.id = `player-${instrument}`;
            audioPlayers[instrument] = audioPlayer;
            
            instrumentDiv.appendChild(instrumentName);
            instrumentDiv.appendChild(audioPlayer);
            instrumentList.appendChild(instrumentDiv);
            
            // トラックコントロールの作成（同時再生用）
            const trackDiv = document.createElement('div');
            trackDiv.className = 'track-control';
            trackDiv.id = `track-${instrument}`;
            trackDiv.dataset.instrument = instrument;
            
            const trackHeader = document.createElement('div');
            trackHeader.className = 'track-header';
            
            const trackName = document.createElement('div');
            trackName.className = 'track-name';
            trackName.textContent = getInstrumentName(instrument);
            
            const trackButtons = document.createElement('div');
            trackButtons.className = 'track-buttons';
            
            const muteBtn = document.createElement('button');
            muteBtn.className = 'btn btn-sm btn-outline-secondary mute-btn';
            muteBtn.textContent = 'ミュート';
            muteBtn.id = `mute-${instrument}`;
            muteBtn.addEventListener('click', function() {
                toggleMute(instrument, this);
            });
            
            const soloBtn = document.createElement('button');
            soloBtn.className = 'btn btn-sm btn-outline-primary solo-btn';
            soloBtn.textContent = 'ソロ';
            soloBtn.id = `solo-${instrument}`;
            soloBtn.addEventListener('click', function() {
                toggleSolo(instrument, this);
            });
            
            trackButtons.appendChild(muteBtn);
            trackButtons.appendChild(soloBtn);
            
            trackHeader.appendChild(trackName);
            trackHeader.appendChild(trackButtons);
            
            const waveformDiv = document.createElement('div');
            waveformDiv.className = 'track-waveform';
            
            const volumeControlDiv = document.createElement('div');
            volumeControlDiv.className = 'volume-control';
            
            const volumeLabel = document.createElement('label');
            volumeLabel.textContent = '音量:';
            
            const volumeSlider = document.createElement('input');
            volumeSlider.type = 'range';
            volumeSlider.className = 'volume-slider form-range';
            volumeSlider.min = '0';
            volumeSlider.max = '2';
            volumeSlider.step = '0.1';
            volumeSlider.value = '1';
            volumeSlider.id = `volume-${instrument}`;
            
            const volumeDisplay = document.createElement('span');
            volumeDisplay.className = 'volume-display';
            volumeDisplay.textContent = '1.0';
            
            volumeSlider.addEventListener('input', function() {
                const value = parseFloat(this.value).toFixed(1);
                volumeDisplay.textContent = value;
                updateVolume(instrument, value);
            });
            
            volumeControlDiv.appendChild(volumeLabel);
            volumeControlDiv.appendChild(volumeSlider);
            volumeControlDiv.appendChild(volumeDisplay);
            
            trackDiv.appendChild(trackHeader);
            trackDiv.appendChild(waveformDiv);
            trackDiv.appendChild(volumeControlDiv);
            
            trackControls.appendChild(trackDiv);
            
            // ミキシングコントロールの作成（最終ミックス用）
            const mixControlDiv = document.createElement('div');
            mixControlDiv.className = 'instrument-control';
            
            const mixControlLabel = document.createElement('div');
            mixControlLabel.className = 'instrument-label';
            mixControlLabel.textContent = getInstrumentName(instrument);
            
            const mixVolumeControlDiv = document.createElement('div');
            mixVolumeControlDiv.className = 'volume-control';
            
            const mixVolumeLabel = document.createElement('label');
            mixVolumeLabel.textContent = '音量:';
            
            const mixVolumeSlider = document.createElement('input');
            mixVolumeSlider.type = 'range';
            mixVolumeSlider.className = 'volume-slider form-range';
            mixVolumeSlider.min = '0';
            mixVolumeSlider.max = '2';
            mixVolumeSlider.step = '0.1';
            mixVolumeSlider.value = '1';
            mixVolumeSlider.id = `mix-volume-${instrument}`;
            
            const mixVolumeDisplay = document.createElement('span');
            mixVolumeDisplay.className = 'volume-display';
            mixVolumeDisplay.textContent = '1.0';
            
            mixVolumeSlider.addEventListener('input', function() {
                mixVolumeDisplay.textContent = parseFloat(this.value).toFixed(1);
            });
            
            mixVolumeControlDiv.appendChild(mixVolumeLabel);
            mixVolumeControlDiv.appendChild(mixVolumeSlider);
            mixVolumeControlDiv.appendChild(mixVolumeDisplay);
            
            mixControlDiv.appendChild(mixControlLabel);
            mixControlDiv.appendChild(mixVolumeControlDiv);
            
            mixingControls.appendChild(mixControlDiv);
        });
        
        // ミックスボタンの表示
        mixBtn.style.display = 'block';
        resultCard.style.display = 'block';
        
        // 既存のミックスファイルがあるか確認
        checkExistingMix();
        
        // 音声データの読み込み
        loadAudioBuffers();
    }
    
    // 既存のミックスファイルがあるか確認する関数
    function checkExistingMix() {
        fetch(`/api/separated_files/${currentFileId}`)
            .then(response => response.json())
            .then(data => {
                if (data.success && data.mix_file) {
                    // 既存のミックスファイルがある場合は表示
                    mixedAudio.src = data.mix_file.path;
                    mixedAudio.style.display = 'block';
                }
            })
            .catch(error => {
                console.error('ミックスファイルの確認中にエラーが発生しました:', error);
            });
    }
    
    // ミックスボタンのイベントリスナー
    mixBtn.addEventListener('click', function() {
        const mixSettings = {};
        
        instruments.forEach(instrument => {
            const volumeSlider = document.getElementById(`mix-volume-${instrument}`);
            mixSettings[instrument] = parseFloat(volumeSlider.value);
        });
        
        // ミックス処理のリクエスト
        fetch(`/mix/${currentFileId}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                instruments: mixSettings
            })
        })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                mixedAudio.src = data.file;
                mixedAudio.style.display = 'block';
                mixedAudio.play();
            } else {
                alert('ミックス処理中にエラーが発生しました: ' + data.error);
            }
        })
        .catch(error => {
            alert('エラーが発生しました: ' + error);
        });
    });
    
    // 同時再生ボタンのイベントリスナー
    playAllBtn.addEventListener('click', function() {
        playAllTracks();
    });
    
    // 停止ボタンのイベントリスナー
    stopAllBtn.addEventListener('click', function() {
        stopAllTracks();
    });
    
    // タイムラインのクリックイベント
    timeline.addEventListener('click', function(e) {
        seekToPosition(e);
    });
    
    // 楽器名の日本語表示
    function getInstrumentName(instrument) {
        const names = {
            'drums': 'ドラム',
            'bass': 'ベース',
            'guitar': 'ギター',
            'piano': 'ピアノ',
            'vocals': 'ボーカル',
            'other': 'その他'
        };
        
        return names[instrument] || instrument;
    }
    
    // Web Audio API関連の関数
    
    // AudioContextの初期化
    function initAudioContext() {
        if (!audioContext) {
            audioContext = new (window.AudioContext || window.webkitAudioContext)();
        }
    }
    
    // 音声データの読み込み
    async function loadAudioBuffers() {
        if (!currentFileId || !instruments.length) return;
        
        // メタデータを取得
        try {
            const metadataResponse = await fetch(`/api/metadata/${currentFileId}`);
            const metadataData = await metadataResponse.json();
            
            if (metadataData.success) {
                maxDuration = metadataData.maxDuration;
                updateTimeDisplay(0, maxDuration);
            }
        } catch (error) {
            console.error('メタデータの取得中にエラーが発生しました:', error);
        }
        
        // 各楽器の音声データを読み込む
        for (const instrument of instruments) {
            try {
                const response = await fetch(`/play/${currentFileId}/${instrument}`);
                const arrayBuffer = await response.arrayBuffer();
                
                // AudioBufferに変換
                initAudioContext();
                const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
                audioBuffers[instrument] = audioBuffer;
                
                // 波形データを取得して表示
                loadWaveform(instrument);
                
                console.log(`${instrument}の音声データを読み込みました`);
            } catch (error) {
                console.error(`${instrument}の読み込み中にエラーが発生しました:`, error);
            }
        }
    }
    
    // 波形データの読み込みと表示
    async function loadWaveform(instrument) {
        try {
            const response = await fetch(`/api/waveform/${currentFileId}/${instrument}`);
            const data = await response.json();
            
            if (data.success) {
                const waveformContainer = document.querySelector(`#track-${instrument} .track-waveform`);
                if (waveformContainer) {
                    // キャンバスの作成
                    const canvas = document.createElement('canvas');
                    canvas.className = 'waveform-canvas';
                    waveformContainer.innerHTML = '';
                    waveformContainer.appendChild(canvas);
                    
                    // 波形の描画
                    const ctx = canvas.getContext('2d');
                    const width = canvas.width = waveformContainer.clientWidth;
                    const height = canvas.height = waveformContainer.clientHeight;
                    
                    ctx.fillStyle = '#007bff';
                    
                    const waveform = data.waveform;
                    const step = Math.ceil(waveform.length / width);
                    
                    for (let i = 0; i < width; i++) {
                        const index = i * step;
                        if (index < waveform.length) {
                            const value = waveform[index] * height;
                            const barHeight = Math.min(value, height / 2);
                            ctx.fillRect(i, height / 2 - barHeight / 2, 1, barHeight);
                        }
                    }
                }
            }
        } catch (error) {
            console.error(`${instrument}の波形データ取得中にエラーが発生しました:`, error);
        }
    }
    
    // 全トラックの同時再生
    function playAllTracks() {
        if (!audioContext) {
            initAudioContext();
        }
        
        // 再生中なら一旦停止
        if (isPlaying) {
            stopAllTracks();
        }
        
        // 各楽器の音声が読み込まれているか確認
        const loadedInstruments = Object.keys(audioBuffers);
        if (loadedInstruments.length === 0) {
            console.log('音声データが読み込まれていません');
            loadAudioBuffers().then(() => {
                // 読み込み完了後に再度再生
                setTimeout(playAllTracks, 500);
            });
            return;
        }
        
        isPlaying = true;
        startTime = audioContext.currentTime - pausedAt;
        pausedAt = 0;
        
        // 各トラックの再生
        for (const instrument of loadedInstruments) {
            // AudioSourceNodeの作成
            const source = audioContext.createBufferSource();
            source.buffer = audioBuffers[instrument];
            
            // GainNodeの作成（音量調整用）
            const gainNode = audioContext.createGain();
            const volumeSlider = document.querySelector(`#volume-${instrument}`);
            if (volumeSlider) {
                gainNode.gain.value = parseFloat(volumeSlider.value);
            } else {
                gainNode.gain.value = 1.0;
            }
            
            // AnalyserNodeの作成（波形表示用）
            const analyserNode = audioContext.createAnalyser();
            analyserNode.fftSize = 256;
            
            // ノードの接続
            source.connect(gainNode);
            gainNode.connect(analyserNode);
            analyserNode.connect(audioContext.destination);
            
            // 再生開始
            source.start(0, pausedAt);
            
            // 参照を保存
            audioSources[instrument] = source;
            gainNodes[instrument] = gainNode;
            analyserNodes[instrument] = analyserNode;
            
            // 再生終了時のイベント
            source.onended = function() {
                if (Object.values(audioSources).every(source => source.onended)) {
                    stopAllTracks();
                }
            };
        }
        
        // タイムラインの更新
        updateTimeline();
    }
    
    // 全トラックの停止
    function stopAllTracks() {
        if (!isPlaying) return;
        
        // 現在の再生位置を保存
        pausedAt = audioContext.currentTime - startTime;
        
        // 全てのソースを停止
        for (const instrument in audioSources) {
            if (audioSources[instrument]) {
                try {
                    audioSources[instrument].stop();
                } catch (e) {
                    // すでに停止している場合のエラーを無視
                }
                audioSources[instrument] = null;
            }
        }
        
        isPlaying = false;
        
        // アニメーションフレームのキャンセル
        if (animationFrameId) {
            cancelAnimationFrame(animationFrameId);
            animationFrameId = null;
        }
    }
    
    // タイムラインの更新
    function updateTimeline() {
        if (!isPlaying) return;
        
        const currentTime = audioContext.currentTime - startTime;
        const progress = Math.min(currentTime / maxDuration, 1);
        
        // プログレスバーの更新
        timelineProgress.style.width = `${progress * 100}%`;
        
        // 時間表示の更新
        updateTimeDisplay(currentTime, maxDuration);
        
        // 再生が終了したかチェック
        if (currentTime >= maxDuration) {
            stopAllTracks();
            return;
        }
        
        // 次のフレームの更新をリクエスト
        animationFrameId = requestAnimationFrame(updateTimeline);
    }
    
    // 時間表示の更新
    function updateTimeDisplay(currentTime, totalTime) {
        const formatTime = (time) => {
            const minutes = Math.floor(time / 60);
            const seconds = Math.floor(time % 60);
            return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
        };
        
        timeDisplay.textContent = `${formatTime(currentTime)} / ${formatTime(totalTime)}`;
    }
    
    // 音量の更新
    function updateVolume(instrument, value) {
        if (gainNodes[instrument]) {
            gainNodes[instrument].gain.value = parseFloat(value);
        }
    }
    
    // トラックのミュート切り替え
    function toggleMute(instrument, button) {
        const volumeSlider = document.querySelector(`#volume-${instrument}`);
        const isMuted = button.classList.contains('active');
        
        if (isMuted) {
            // ミュート解除
            button.classList.remove('active');
            if (gainNodes[instrument] && volumeSlider) {
                gainNodes[instrument].gain.value = parseFloat(volumeSlider.value);
            }
        } else {
            // ミュート
            button.classList.add('active');
            if (gainNodes[instrument]) {
                gainNodes[instrument].gain.value = 0;
            }
        }
    }
    
    // トラックのソロ切り替え
    function toggleSolo(instrument, button) {
        const isSolo = button.classList.contains('active');
        
        if (isSolo) {
            // ソロ解除
            button.classList.remove('active');
            soloEnabled = false;
            
            // 全てのトラックを元の音量に戻す
            for (const inst in gainNodes) {
                const volumeSlider = document.querySelector(`#volume-${inst}`);
                const muteBtn = document.querySelector(`#mute-${inst}`);
                
                if (gainNodes[inst] && volumeSlider && !muteBtn.classList.contains('active')) {
                    gainNodes[inst].gain.value = parseFloat(volumeSlider.value);
                }
            }
        } else {
            // ソロ有効化
            // 他のソロボタンを無効化
            const soloButtons = document.querySelectorAll('.solo-btn.active');
            soloButtons.forEach(btn => btn.classList.remove('active'));
            
            button.classList.add('active');
            soloEnabled = true;
            
            // 選択したトラック以外をミュート
            for (const inst in gainNodes) {
                if (inst === instrument) {
                    const volumeSlider = document.querySelector(`#volume-${inst}`);
                    if (gainNodes[inst] && volumeSlider) {
                        gainNodes[inst].gain.value = parseFloat(volumeSlider.value);
                    }
                } else {
                    if (gainNodes[inst]) {
                        gainNodes[inst].gain.value = 0;
                    }
                }
            }
        }
    }
    
    // タイムラインのクリックイベント（シーク機能）
    function seekToPosition(e) {
        const rect = timeline.getBoundingClientRect();
        const clickPosition = (e.clientX - rect.left) / rect.width;
        const seekTime = clickPosition * maxDuration;
        
        if (isPlaying) {
            stopAllTracks();
            pausedAt = seekTime;
            playAllTracks();
        } else {
            pausedAt = seekTime;
            updateTimeDisplay(pausedAt, maxDuration);
            timelineProgress.style.width = `${clickPosition * 100}%`;
        }
    }
    
    // 過去の分離音源タブがクリックされたときに一覧を読み込む
    historyTab.addEventListener('click', function() {
        loadSeparatedFiles();
    });
    
    // 過去の分離音源一覧を読み込む関数
    function loadSeparatedFiles() {
        historyLoading.style.display = 'block';
        historyEmpty.style.display = 'none';
        
        // 既存のカードを削除（ローディングとエンプティ表示以外）
        const cards = historyList.querySelectorAll('.col');
        cards.forEach(card => card.remove());
        
        fetch('/api/separated_files')
            .then(response => response.json())
            .then(data => {
                historyLoading.style.display = 'none';
                
                if (data.success && data.files && data.files.length > 0) {
                    separatedFiles = data.files;
                    renderSeparatedFiles();
                } else {
                    historyEmpty.style.display = 'block';
                }
            })
            .catch(error => {
                historyLoading.style.display = 'none';
                historyEmpty.style.display = 'block';
                historyEmpty.querySelector('p').textContent = 'エラーが発生しました: ' + error;
                console.error('過去の分離音源の読み込み中にエラーが発生しました:', error);
            });
    }
    
    // 過去の分離音源一覧を表示する関数
    function renderSeparatedFiles() {
        if (separatedFiles.length === 0) {
            historyEmpty.style.display = 'block';
            return;
        }
        
        historyEmpty.style.display = 'none';
        
        separatedFiles.forEach(file => {
            const col = document.createElement('div');
            col.className = 'col';
            
            const card = document.createElement('div');
            card.className = 'card h-100 history-card';
            
            const cardBody = document.createElement('div');
            cardBody.className = 'card-body';
            
            const title = document.createElement('h5');
            title.className = 'card-title';
            title.textContent = file.song_name;
            
            const date = document.createElement('p');
            date.className = 'card-text text-muted history-date';
            const dateStr = file.date && file.time ? 
                `${file.date.substring(0, 4)}/${file.date.substring(4, 6)}/${file.date.substring(6, 8)} ${file.time.substring(0, 2)}:${file.time.substring(2, 4)}` : 
                file.created_at;
            date.textContent = `作成日時: ${dateStr}`;
            
            const instruments = document.createElement('p');
            instruments.className = 'card-text history-instruments';
            instruments.textContent = '含まれる楽器: ' + file.instruments.map(i => getInstrumentName(i)).join(', ');
            
            const loadBtn = document.createElement('button');
            loadBtn.className = 'btn btn-primary';
            loadBtn.textContent = '読み込む';
            loadBtn.addEventListener('click', function() {
                loadSeparatedFile(file.id);
            });
            
            cardBody.appendChild(title);
            cardBody.appendChild(date);
            cardBody.appendChild(instruments);
            cardBody.appendChild(loadBtn);
            card.appendChild(cardBody);
            col.appendChild(card);
            
            historyList.appendChild(col);
        });
    }
    
    // 特定の分離済み音源を読み込む関数
    function loadSeparatedFile(fileId) {
        fetch(`/api/separated_files/${fileId}`)
            .then(response => response.json())
            .then(data => {
                if (data.success) {
                    // 現在のファイルIDを設定
                    currentFileId = data.id;
                    
                    // 楽器リストを設定
                    instruments = data.instruments;
                    
                    // 結果を表示
                    displayResults();
                    
                    // タブを結果表示に切り替え
                    const uploadTab = document.getElementById('upload-tab');
                    uploadTab.click();
                    
                    // 結果カードまでスクロール
                    resultCard.scrollIntoView({ behavior: 'smooth' });
                } else {
                    alert('エラー: ' + data.error);
                }
            })
            .catch(error => {
                alert('エラーが発生しました: ' + error);
                console.error('分離済み音源の読み込み中にエラーが発生しました:', error);
            });
    }
    
    // 同時再生機能の初期化
    function initPlaybackFeature() {
        // AudioContextの初期化
        initAudioContext();
        
        // 音声データの読み込み
        loadAudioBuffers();
    }
});
