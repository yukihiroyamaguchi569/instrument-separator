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
    
    let currentFileId = null;
    let instruments = [];
    let audioPlayers = {};
    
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
            
            // ミキシングコントロールの作成
            const mixControlDiv = document.createElement('div');
            mixControlDiv.className = 'instrument-control';
            
            const mixControlLabel = document.createElement('div');
            mixControlLabel.className = 'instrument-label';
            mixControlLabel.textContent = getInstrumentName(instrument);
            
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
                volumeDisplay.textContent = parseFloat(this.value).toFixed(1);
            });
            
            volumeControlDiv.appendChild(volumeLabel);
            volumeControlDiv.appendChild(volumeSlider);
            volumeControlDiv.appendChild(volumeDisplay);
            
            mixControlDiv.appendChild(mixControlLabel);
            mixControlDiv.appendChild(volumeControlDiv);
            
            mixingControls.appendChild(mixControlDiv);
        });
        
        // ミックスボタンの表示
        mixBtn.style.display = 'block';
        resultCard.style.display = 'block';
    }
    
    // ミックスボタンのイベントリスナー
    mixBtn.addEventListener('click', function() {
        const mixSettings = {};
        
        instruments.forEach(instrument => {
            const volumeSlider = document.getElementById(`volume-${instrument}`);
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
});
