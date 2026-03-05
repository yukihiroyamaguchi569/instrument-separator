# Pythonプロジェクトの初期セットアップマニュアル

## 概要
このマニュアルでは、AIを活用したPythonプロジェクトの初期セットアップ手順を説明します。Gitリポジトリの設定と仮想環境のセットアップに焦点を当てています。

## 1. Gitリポジトリの設定

### 1.1 Gitリポジトリの初期化
```bash
git init
```

### 1.2 .gitignoreファイルの作成
```bash
touch .gitignore
```

以下の内容を`.gitignore`ファイルに追加します：
```
# バイトコンパイル済みファイル
__pycache__/
*.py[cod]
*$py.class

# 仮想環境
venv/
env/
ENV/

# ログファイル
*.log

# ローカル設定ファイル
.env
.env.local

# IDE関連
.idea/
.vscode/
*.swp
*.swo

# キャッシュディレクトリ
.pytest_cache/
.coverage
htmlcov/

# 分散ビルドディレクトリ
dist/
build/
*.egg-info/

# プロジェクト固有のディレクトリ（例：音源分離プロジェクトの場合）
separated/
uploads/
```

### 1.3 初期コミットの作成
```bash
git add .
git commit -m "初期コミット"
```

## 2. 仮想環境の設定

### 2.1 仮想環境の作成
```bash
python -m venv venv
```

### 2.2 仮想環境のアクティベート
#### macOS/Linux:
```bash
source venv/bin/activate
```

#### Windows（コマンドプロンプト）:
```bash
venv\Scripts\activate.bat
```

#### Windows（PowerShell）:
```bash
venv\Scripts\Activate.ps1
```

### 2.3 必要なパッケージのインストール
```bash
pip install -r requirements.txt
```

### 2.4 依存関係の管理
新しいパッケージをインストールしたら、requirements.txtを更新：
```bash
pip freeze > requirements.txt
```

## 3. プロジェクト構造の整理

推奨されるプロジェクト構造：
```
プロジェクト/
├── app.py            # メインアプリケーション
├── models/           # AIモデル関連ファイル
├── static/           # 静的ファイル（CSS, JS）
├── templates/        # HTMLテンプレート
├── tests/            # テストコード
├── config.py         # 設定ファイル
├── .env.example      # 環境変数のサンプル
├── README.md         # プロジェクト説明
├── requirements.txt  # 依存パッケージリスト
└── .gitignore        # Gitの除外ファイル設定
```

## 4. 環境変数の管理

`.env.example`ファイルを作成して必要な環境変数を記載：
```
# アプリケーション設定
DEBUG=True
SECRET_KEY=your_secret_key_here
PORT=8080

# モデル設定
MODEL_PATH=/path/to/model
```

実際の`.env`ファイルは`.gitignore`に含め、秘密情報を保護します。

## 5. README.mdの作成

基本的なREADME.mdの例：
```markdown
# プロジェクト名

## 概要
このプロジェクトは〇〇を行うためのAIアプリケーションです。

## インストール方法
1. リポジトリをクローン
   ```
   git clone https://github.com/username/project.git
   ```
2. 仮想環境を作成してアクティベート
   ```
   python -m venv venv
   source venv/bin/activate  # Windowsの場合: venv\Scripts\activate
   ```
3. 依存パッケージをインストール
   ```
   pip install -r requirements.txt
   ```

## 使用方法
1. アプリケーションを起動
   ```
   python app.py
   ```
2. ブラウザで http://localhost:8080 にアクセス
```

## 6. コード品質管理ツールの導入（オプション）

### 6.1 開発用パッケージのインストール
```bash
pip install pytest flake8 black isort
```

### 6.2 pre-commitフックの設定
```bash
pip install pre-commit
```

`.pre-commit-config.yaml`ファイルを作成：
```yaml
repos:
-   repo: https://github.com/pre-commit/pre-commit-hooks
    rev: v4.4.0
    hooks:
    -   id: trailing-whitespace
    -   id: end-of-file-fixer
    -   id: check-yaml
    -   id: check-added-large-files

-   repo: https://github.com/pycqa/flake8
    rev: 6.0.0
    hooks:
    -   id: flake8

-   repo: https://github.com/pycqa/isort
    rev: 5.12.0
    hooks:
    -   id: isort

-   repo: https://github.com/psf/black
    rev: 23.3.0
    hooks:
    -   id: black
```

pre-commitフックをインストール：
```bash
pre-commit install
```

## AIへの参照ポイント

### Gitセットアップ
- リポジトリ初期化: `git init`
- 除外ファイル設定: `.gitignore` ファイルの作成
- コミット作成: `git add .` → `git commit -m "メッセージ"`

### 仮想環境セットアップ
- 仮想環境の作成: `python -m venv venv`
- 仮想環境のアクティベート: `source venv/bin/activate` (OS別に異なる)
- 依存関係のインストール: `pip install -r requirements.txt`
- 依存関係の保存: `pip freeze > requirements.txt`
