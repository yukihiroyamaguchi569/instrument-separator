import os
import uuid
import ssl
import time
import datetime
import re
import urllib.request
import json
from flask import Flask, render_template, request, jsonify, send_from_directory
import torch
from demucs.pretrained import get_model
from demucs.apply import apply_model
from demucs.audio import AudioFile, save_audio
import warnings
from flask_socketio import SocketIO, emit
warnings.filterwarnings("ignore", category=UserWarning)

# SSL証明書の検証をバイパス（開発環境のみ）
ssl._create_default_https_context = ssl._create_unverified_context
import numpy as np
import librosa
import soundfile as sf
from werkzeug.utils import secure_filename
import base64

app = Flask(__name__)
socketio = SocketIO(app, cors_allowed_origins="*")
app.config['UPLOAD_FOLDER'] = 'uploads'
app.config['SEPARATED_FOLDER'] = 'separated'
app.config['ALLOWED_EXTENSIONS'] = {'mp3', 'wav', 'ogg', 'flac'}
app.config['MAX_CONTENT_LENGTH'] = 50 * 1024 * 1024  # 50MB制限

# 処理状況を保存する辞書
processing_status = {}

# 必要なディレクトリの作成
os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)
os.makedirs(app.config['SEPARATED_FOLDER'], exist_ok=True)

# ファイル拡張子の確認
def allowed_file(filename):
    return '.' in filename and \
           filename.rsplit('.', 1)[1].lower() in app.config['ALLOWED_EXTENSIONS']

# Demucsモデルの読み込み
def load_model():
    model = get_model(name="htdemucs")
    device = "cuda" if torch.cuda.is_available() else "cpu"
    model.to(device)
    return model

# 音源分離処理
def separate_audio(model, audio_path, output_dir, session_id):
    try:
        # 処理状況を初期化
        processing_status[session_id] = {
            'status': '開始',
            'progress': 0,
            'current_step': '初期化中'
        }
        socketio.emit('status_update', processing_status[session_id], room=session_id)
        
        # デバイスの設定
        processing_status[session_id]['current_step'] = 'デバイスの設定'
        processing_status[session_id]['progress'] = 5
        socketio.emit('status_update', processing_status[session_id], room=session_id)
        
        device = "cuda" if torch.cuda.is_available() else "cpu"
        print(f"使用デバイス: {device}")
        model = model.to(device)
        
        # 音声ファイルの読み込み
        processing_status[session_id]['current_step'] = '音声ファイルの読み込み'
        processing_status[session_id]['progress'] = 10
        socketio.emit('status_update', processing_status[session_id], room=session_id)
        
        print(f"音声ファイルを読み込み中: {audio_path}")
        wav = AudioFile(audio_path).read(streams=0, samplerate=44100, channels=2)
        wav = wav.to(device)
        
        # 音源分離の実行
        processing_status[session_id]['current_step'] = '音源分離処理中'
        processing_status[session_id]['progress'] = 30
        socketio.emit('status_update', processing_status[session_id], room=session_id)
        
        print("音源分離を実行中...")
        with torch.no_grad():
            sources = apply_model(model, wav.unsqueeze(0))
            sources = sources.cpu()
        
        # 分離した音源の保存
        processing_status[session_id]['current_step'] = '分離した音源を保存中'
        processing_status[session_id]['progress'] = 70
        socketio.emit('status_update', processing_status[session_id], room=session_id)
        
        track_name = os.path.splitext(os.path.basename(audio_path))[0]
        instrument_names = model.sources
        
        result_files = {}
        
        for i, source in enumerate(sources[0]):
            instrument = instrument_names[i]
            processing_status[session_id]['current_step'] = f'{instrument}を保存中'
            processing_status[session_id]['progress'] = 70 + (i + 1) * 30 // len(instrument_names)
            socketio.emit('status_update', processing_status[session_id], room=session_id)
            
            print(f"{instrument}を保存中...")
            source_path = os.path.join(output_dir, f"{track_name}_{instrument}.wav")
            try:
                # torchcodecを使用せずに保存を試みる
                save_audio(source, source_path, samplerate=44100, use_torchcodec=False)
            except Exception as save_error:
                print(f"通常の保存方法でエラーが発生しました: {save_error}")
                # 代替の保存方法を試す
                try:
                    # NumPyに変換してから保存
                    source_np = source.cpu().numpy()
                    sf.write(source_path, source_np.T, 44100)
                    print(f"代替方法で{instrument}を保存しました")
                except Exception as alt_error:
                    print(f"代替保存方法でもエラーが発生しました: {alt_error}")
                    raise
            
            result_files[instrument] = source_path
        
        # 処理完了
        processing_status[session_id]['current_step'] = '処理完了'
        processing_status[session_id]['progress'] = 100
        processing_status[session_id]['status'] = '完了'
        socketio.emit('status_update', processing_status[session_id], room=session_id)
        
        return result_files
    except Exception as e:
        error_msg = f"音源分離中にエラーが発生しました: {str(e)}"
        print(error_msg)
        processing_status[session_id] = {
            'status': 'エラー',
            'progress': 0,
            'current_step': error_msg
        }
        socketio.emit('status_update', processing_status[session_id], room=session_id)
        raise

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/upload', methods=['POST'])
def upload_file():
    if 'file' not in request.files:
        return jsonify({'error': 'ファイルがありません'}), 400
    
    file = request.files['file']
    
    if file.filename == '':
        return jsonify({'error': 'ファイルが選択されていません'}), 400
    
    if file and allowed_file(file.filename):
        # 現在の日時を取得
        current_time = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
        filename = secure_filename(file.filename)
        base_name, ext = os.path.splitext(filename)
        
        # 曲名から安全なフォルダ名を作成（特殊文字を除去）
        safe_name = re.sub(r'[^\w\s-]', '', base_name)
        safe_name = re.sub(r'[-\s]+', '_', safe_name).strip('_')
        
        # 曲名を最初の10文字に制限
        if len(safe_name) > 10:
            safe_name = safe_name[:10]
            
        # フォルダIDを「曲名_日時」形式で作成
        folder_id = f"{safe_name}_{current_time}"
        unique_filename = f"{base_name}_{folder_id}{ext}"
        
        file_path = os.path.join(app.config['UPLOAD_FOLDER'], unique_filename)
        file.save(file_path)
        print(f"ファイルを保存しました: {file_path}")
        
        # 処理状況を初期化
        processing_status[folder_id] = {
            'status': '準備中',
            'progress': 0,
            'current_step': 'ファイルをアップロード中'
        }
        
        # 即座にレスポンスを返す
        return jsonify({
            'success': True,
            'message': '処理を開始します',
            'id': folder_id
        })
    
    return jsonify({'error': '許可されていないファイル形式です'}), 400

@socketio.on('start_processing')
def handle_start_processing(data):
    folder_id = data['id']
    
    # クライアントをセッションルームに参加させる
    socketio.emit('processing_started', {'id': folder_id}, room=request.sid)
    
    try:
        # 処理状況を更新
        processing_status[folder_id]['status'] = '処理中'
        processing_status[folder_id]['current_step'] = 'モデルを読み込み中'
        processing_status[folder_id]['progress'] = 2
        socketio.emit('status_update', processing_status[folder_id], room=request.sid)
        
        # ファイルパスを取得
        files = os.listdir(app.config['UPLOAD_FOLDER'])
        matching_files = [f for f in files if folder_id in f]
        
        if not matching_files:
            socketio.emit('processing_error', {'error': 'ファイルが見つかりません'}, room=request.sid)
            return
        
        file_path = os.path.join(app.config['UPLOAD_FOLDER'], matching_files[0])
        
        # モデルの読み込み
        print("モデルを読み込み中...")
        model = load_model()
        
        # 出力ディレクトリの作成
        output_dir = os.path.join(app.config['SEPARATED_FOLDER'], folder_id)
        os.makedirs(output_dir, exist_ok=True)
        
        # 音源分離の実行
        result_files = separate_audio(model, file_path, output_dir, request.sid)
        
        # 処理完了を通知
        socketio.emit('processing_complete', {
            'success': True,
            'message': '音源分離が完了しました',
            'id': folder_id,
            'instruments': list(result_files.keys())
        }, room=request.sid)
        
    except Exception as e:
        error_msg = f'処理中にエラーが発生しました: {str(e)}'
        print(error_msg)
        socketio.emit('processing_error', {'error': error_msg}, room=request.sid)

@app.route('/play/<folder_id>/<instrument>')
def play_instrument(folder_id, instrument):
    # セキュリティチェック
    if '..' in folder_id or '/' in folder_id:
        return jsonify({'error': '無効なIDです'}), 400
    
    if '..' in instrument or '/' in instrument:
        return jsonify({'error': '無効な楽器名です'}), 400
    
    # ファイルパスの構築
    directory = os.path.join(app.config['SEPARATED_FOLDER'], folder_id)
    
    # ディレクトリ内のファイルを検索
    try:
        files = os.listdir(directory)
        matching_files = [f for f in files if instrument in f]
        
        if matching_files:
            return send_from_directory(directory, matching_files[0])
        else:
            return jsonify({'error': 'ファイルが見つかりません'}), 404
    except Exception as e:
        return jsonify({'error': f'エラーが発生しました: {str(e)}'}), 500

@app.route('/mix/<folder_id>', methods=['POST'])
def mix_instruments(folder_id):
    data = request.json
    if not data or 'instruments' not in data:
        return jsonify({'error': 'データが不正です'}), 400
    
    instruments = data['instruments']  # {'drums': 0.8, 'vocals': 1.2, ...}
    
    try:
        directory = os.path.join(app.config['SEPARATED_FOLDER'], folder_id)
        files = os.listdir(directory)
        
        mixed = None
        sr = 44100
        
        # 各楽器のファイルを読み込んで混合
        for instr, volume in instruments.items():
            matching_files = [f for f in files if instr in f]
            if matching_files:
                file_path = os.path.join(directory, matching_files[0])
                audio, sr = librosa.load(file_path, sr=None, mono=False)
                
                # ボリューム調整
                audio = audio * float(volume)
                
                if mixed is None:
                    mixed = audio
                else:
                    # チャンネル数の調整
                    if len(audio.shape) == 1:
                        audio = np.vstack([audio, audio])
                    if len(mixed.shape) == 1:
                        mixed = np.vstack([mixed, mixed])
                    
                    # 長さの調整
                    min_len = min(mixed.shape[1], audio.shape[1])
                    mixed = mixed[:, :min_len]
                    audio = audio[:, :min_len]
                    
                    mixed += audio
        
        if mixed is not None:
            # クリッピングを防ぐためにノーマライズ
            max_val = np.max(np.abs(mixed))
            if max_val > 1.0:
                mixed = mixed / max_val * 0.9
            
            # 混合した音声を保存
            output_file = f"mix_{folder_id}.wav"
            output_path = os.path.join(directory, output_file)
            sf.write(output_path, mixed.T, sr)
            
            return jsonify({
                'success': True,
                'file': f'/play_mix/{folder_id}/{output_file}'
            })
        else:
            return jsonify({'error': '有効な音声ファイルが見つかりませんでした'}), 404
    
    except Exception as e:
        return jsonify({'error': f'ミックス処理中にエラーが発生しました: {str(e)}'}), 500

@app.route('/play_mix/<folder_id>/<filename>')
def play_mix(folder_id, filename):
    directory = os.path.join(app.config['SEPARATED_FOLDER'], folder_id)
    return send_from_directory(directory, filename)

@app.route('/api/separated_files')
def get_separated_files():
    """分離済み音源の一覧を取得するAPI"""
    try:
        separated_dir = app.config['SEPARATED_FOLDER']
        if not os.path.exists(separated_dir):
            return jsonify({'error': '分離済み音源フォルダが見つかりません'}), 404
        
        # フォルダ内のすべてのサブディレクトリを取得
        folders = [f for f in os.listdir(separated_dir) 
                  if os.path.isdir(os.path.join(separated_dir, f))]
        
        result = []
        for folder_id in folders:
            folder_path = os.path.join(separated_dir, folder_id)
            
            # フォルダ名から情報を抽出
            name_parts = folder_id.split('_')
            song_name = name_parts[0] if len(name_parts) > 0 else "不明"
            
            # 日時情報の抽出（フォーマット: YYYYMMDD_HHMMSS）
            date_str = None
            time_str = None
            if len(name_parts) >= 3:
                date_str = name_parts[-2]
                time_str = name_parts[-1]
            
            # フォルダ内のファイル一覧を取得して楽器パートを特定
            files = os.listdir(folder_path)
            instruments = []
            for file in files:
                if file.endswith('.wav') and not file.startswith('mix_'):
                    # ファイル名から楽器名を抽出
                    parts = file.split('_')
                    if len(parts) > 1:
                        instrument = parts[-1].split('.')[0]  # 拡張子を除去
                        if instrument not in instruments:
                            instruments.append(instrument)
            
            # フォルダの作成日時
            creation_time = os.path.getctime(folder_path)
            created_at = datetime.datetime.fromtimestamp(creation_time).strftime('%Y-%m-%d %H:%M:%S')
            
            # 結果に追加
            result.append({
                'id': folder_id,
                'song_name': song_name,
                'date': date_str,
                'time': time_str,
                'created_at': created_at,
                'instruments': instruments
            })
        
        # 作成日時の新しい順にソート
        result.sort(key=lambda x: x['created_at'], reverse=True)
        
        return jsonify({'success': True, 'files': result})
    
    except Exception as e:
        return jsonify({'error': f'エラーが発生しました: {str(e)}'}), 500

@app.route('/api/separated_files/<folder_id>')
def get_separated_file_detail(folder_id):
    """特定の分離済み音源の詳細情報を取得するAPI"""
    try:
        # セキュリティチェック
        if '..' in folder_id or '/' in folder_id:
            return jsonify({'error': '無効なIDです'}), 400
        
        folder_path = os.path.join(app.config['SEPARATED_FOLDER'], folder_id)
        if not os.path.exists(folder_path):
            return jsonify({'error': 'フォルダが見つかりません'}), 404
        
        # フォルダ内のファイル一覧を取得
        files = os.listdir(folder_path)
        
        # 楽器ごとのファイル情報を収集
        instrument_files = {}
        mix_file = None
        
        for file in files:
            file_path = os.path.join(folder_path, file)
            if os.path.isfile(file_path) and file.endswith('.wav'):
                if file.startswith('mix_'):
                    mix_file = {
                        'filename': file,
                        'path': f'/play_mix/{folder_id}/{file}'
                    }
                else:
                    # ファイル名から楽器名を抽出
                    parts = file.split('_')
                    if len(parts) > 1:
                        instrument = parts[-1].split('.')[0]  # 拡張子を除去
                        instrument_files[instrument] = {
                            'filename': file,
                            'path': f'/play/{folder_id}/{instrument}'
                        }
        
        # フォルダ名から情報を抽出
        name_parts = folder_id.split('_')
        song_name = name_parts[0] if len(name_parts) > 0 else "不明"
        
        # 日時情報の抽出（フォーマット: YYYYMMDD_HHMMSS）
        date_str = None
        time_str = None
        if len(name_parts) >= 3:
            date_str = name_parts[-2]
            time_str = name_parts[-1]
        
        # フォルダの作成日時
        creation_time = os.path.getctime(folder_path)
        created_at = datetime.datetime.fromtimestamp(creation_time).strftime('%Y-%m-%d %H:%M:%S')
        
        return jsonify({
            'success': True,
            'id': folder_id,
            'song_name': song_name,
            'date': date_str,
            'time': time_str,
            'created_at': created_at,
            'instruments': list(instrument_files.keys()),
            'instrument_files': instrument_files,
            'mix_file': mix_file
        })
    
    except Exception as e:
        return jsonify({'error': f'エラーが発生しました: {str(e)}'}), 500

@app.route('/api/waveform/<folder_id>/<instrument>')
def get_waveform(folder_id, instrument):
    """楽器トラックの波形データを取得するAPI"""
    try:
        # セキュリティチェック
        if '..' in folder_id or '/' in folder_id:
            return jsonify({'error': '無効なIDです'}), 400
        
        if '..' in instrument or '/' in instrument:
            return jsonify({'error': '無効な楽器名です'}), 400
        
        # ファイルパスの構築
        directory = os.path.join(app.config['SEPARATED_FOLDER'], folder_id)
        
        # ディレクトリ内のファイルを検索
        files = os.listdir(directory)
        matching_files = [f for f in files if instrument in f]
        
        if not matching_files:
            return jsonify({'error': 'ファイルが見つかりません'}), 404
        
        file_path = os.path.join(directory, matching_files[0])
        
        # 波形データの生成（librosaを使用）
        y, sr = librosa.load(file_path, sr=None, mono=True)
        
        # データ量を減らすためにダウンサンプリング
        hop_length = 1024
        waveform = np.mean(np.abs(y.reshape(-1, hop_length)), axis=1).tolist()
        
        return jsonify({
            'success': True,
            'waveform': waveform,
            'sampleRate': sr,
            'duration': len(y) / sr
        })
    
    except Exception as e:
        return jsonify({'error': f'エラーが発生しました: {str(e)}'}), 500

@app.route('/api/metadata/<folder_id>')
def get_audio_metadata(folder_id):
    """フォルダ内の全ての楽器トラックのメタデータを取得するAPI"""
    try:
        # セキュリティチェック
        if '..' in folder_id or '/' in folder_id:
            return jsonify({'error': '無効なIDです'}), 400
        
        directory = os.path.join(app.config['SEPARATED_FOLDER'], folder_id)
        if not os.path.exists(directory):
            return jsonify({'error': 'フォルダが見つかりません'}), 404
        
        # フォルダ内のファイル一覧を取得
        files = os.listdir(directory)
        
        # 楽器ごとのメタデータを収集
        metadata = {}
        max_duration = 0
        
        for file in files:
            file_path = os.path.join(directory, file)
            if os.path.isfile(file_path) and file.endswith('.wav') and not file.startswith('mix_'):
                # ファイル名から楽器名を抽出
                parts = file.split('_')
                if len(parts) > 1:
                    instrument = parts[-1].split('.')[0]  # 拡張子を除去
                    
                    # メタデータの取得
                    y, sr = librosa.load(file_path, sr=None, mono=True, duration=1)  # 最初の1秒だけ読み込んでメタデータを取得
                    duration = librosa.get_duration(path=file_path)
                    
                    metadata[instrument] = {
                        'sampleRate': sr,
                        'duration': duration,
                        'path': f'/play/{folder_id}/{instrument}'
                    }
                    
                    max_duration = max(max_duration, duration)
        
        return jsonify({
            'success': True,
            'metadata': metadata,
            'maxDuration': max_duration
        })
    
    except Exception as e:
        return jsonify({'error': f'エラーが発生しました: {str(e)}'}), 500

if __name__ == '__main__':
    socketio.run(app, host='0.0.0.0', port=8080, debug=True, allow_unsafe_werkzeug=True)