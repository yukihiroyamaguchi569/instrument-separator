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
    
    let currentFileId = null;
    let instruments = [];
    let audioPlayers = {};
    let separatedFiles = [];
    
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
        mixedAudio.style.display = 'none';
        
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
        
        // 既存のミックスファイルがあるか確認
        checkExistingMix();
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
});
