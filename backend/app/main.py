"""Entry point:  python -m uvicorn app.main:app --reload"""

from dotenv import load_dotenv

load_dotenv()

from app.api.factory import create_app  # noqa: E402

app = create_app()