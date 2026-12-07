from flask import Flask, jsonify

app = Flask(__name__)


@app.get("/")
def index():
    return jsonify(ok=True, service="hackhour-python-app")


@app.get("/health")
def health():
    return "ok"


if __name__ == "__main__":
    app.run(port=5000)
