"""Point d'entrée Uvicorn pour lancer la passerelle SURGISUTURE AI (port 8000)."""

import os
import uvicorn

from surgisuture_gateway.app import app

if __name__ == "__main__":
    port = int(os.getenv("SURGISUTURE_PORT", "8000"))
    uvicorn.run(app, host="127.0.0.1", port=port)
