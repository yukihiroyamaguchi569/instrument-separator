# Python仮想環境（venv）のセットアップ手順

## 概要
Python仮想環境（venv）は、プロジェクトごとに独立した環境を作成し、依存関係の競合を避けるための仕組みです。AIが参照しやすいように、手順を明確に記載します。

## 1. 仮想環境の作成

### コマンド
```bash
python -m venv venv
```

### 説明
- `python -m venv`: Pythonの標準ライブラリに含まれるvenvモジュールを実行
- `venv`: 作成する仮想環境のディレクトリ名（任意の名前に変更可能）

## 2. 仮想環境のアクティベート

### macOS/Linux
```bash
source venv/bin/activate
```

### Windows（コマンドプロンプト）
```bash
venv\Scripts\activate.bat
```

### Windows（PowerShell）
```bash
venv\Scripts\Activate.ps1
```

### アクティベート後
コマンドラインの先頭に `(venv)` と表示されれば成功です。

## 3. パッケージのインストール

### requirements.txtがある場合
```bash
pip install -r requirements.txt
```

### 個別にインストールする場合
```bash
pip install パッケージ名
```

## 4. 仮想環境の終了（デアクティベート）

```bash
deactivate
```

## 5. 依存パッケージの管理

### 現在のパッケージ一覧をrequirements.txtに出力
```bash
pip freeze > requirements.txt
```

## 6. 仮想環境の削除

仮想環境を削除するには、単にvenvディレクトリを削除します。
```bash
rm -rf venv  # macOS/Linux
# または
rmdir /s /q venv  # Windows
```

## 注意点

1. 仮想環境のディレクトリ（venv/）は通常 `.gitignore` に追加し、バージョン管理から除外します
2. プロジェクトのルートディレクトリで仮想環境を作成するのが一般的です
3. Pythonのバージョンは仮想環境作成時のバージョンで固定されます
4. 複数のプロジェクトで作業する場合は、それぞれに独立した仮想環境を作成してください

## AIへの参照ポイント

- 仮想環境の作成: `python -m venv venv`
- 仮想環境のアクティベート: `source venv/bin/activate` (OS別に異なる)
- 依存関係のインストール: `pip install -r requirements.txt`
- 依存関係の保存: `pip freeze > requirements.txt`
