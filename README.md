# 楽器分離アプリ

このアプリケーションは、音楽ファイルをアップロードして各楽器パートに分離し、個別に再生したり、ミキシングしたりすることができるツールです。バンド練習や音楽学習に役立ちます。

## 機能

- 音楽ファイル（MP3、WAV、OGG、FLAC）のアップロード
- AIによる楽器パートの分離（ドラム、ベース、ギター、ボーカルなど）
- 各楽器パートの個別再生
- 楽器ごとの音量調整とカスタムミキシング

## 必要条件

- Python 3.8以上
- FFmpeg
- PyTorch

## インストール方法

1. リポジトリをクローン

```bash
git clone https://github.com/yourusername/instrument-separator.git
cd instrument-separator
```

2. 仮想環境を作成して有効化（推奨）

```bash
python3 -m venv venv
source venv/bin/activate  # Linuxの場合
# または
venv\Scripts\activate  # Windowsの場合
```

3. 必要なパッケージをインストール

```bash
pip install -r requirements.txt
```

4. FFmpegのインストール

- **Linux**:

  ```bash
  sudo apt-get install ffmpeg
  ```
- **macOS**:

  ```bash
  brew install ffmpeg
  ```
- **Windows**:
  [FFmpegの公式サイト](https://ffmpeg.org/download.html)からダウンロードしてインストール

## 使用方法

1. アプリケーションを起動

```bash
python app.py
```

2. ブラウザで http://127.0.0.1:8080/ にアクセス
3. 音楽ファイルをアップロード
4. 分離処理が完了するのを待つ
5. 各楽器パートを個別に再生するか、音量を調整してカスタムミックスを作成

## 技術情報

このアプリケーションは以下の技術を使用しています：

- **Flask**: Webアプリケーションフレームワーク
- **Demucs**: Facebookが開発した高品質な音源分離モデル
- **PyTorch**: ディープラーニングフレームワーク
- **librosa**: 音声分析ライブラリ
- **Bootstrap**: フロントエンドデザイン

## 注意事項

- 処理には時間がかかる場合があります（特に長い曲や高品質な音源の場合）
- 分離の品質は元の音源の品質や複雑さによって異なります
- 大きなファイルの処理にはより多くのメモリが必要です

## GitHubへのアップロード方法

このリポジトリをGitHubにアップロードする際は、以下の点に注意してください：

1. `.gitignore`ファイルが正しく設定されていることを確認
   - 音声ファイル、モデルファイル、仮想環境などの大きなファイルが除外されている

2. リポジトリのサイズを小さく保つ方法
   - `uploads/`と`separated/`ディレクトリは`.gitignore`で除外されているため、アップロード前に手動でバックアップが必要
   - モデルファイルはアプリ初回起動時に自動的にダウンロードされるため、含める必要はない

3. 初めてクローンした後の使い方
   - リポジトリをクローン後、`uploads/`と`separated/`ディレクトリを作成
   - 必要なパッケージをインストールし、アプリを起動すると必要なモデルが自動的にダウンロードされる

## ライセンス

MITライセンス
