# Stand-in for platform-backend's project status (GET /projects/{id}/status) and for
# rest-source-auth (POST /users, POST /registrations). GET /_calls returns what it received.
import http.server, json
calls = []
STATUS = {"paprka": True, "default": False}
class H(http.server.BaseHTTPRequestHandler):
    def reply(s, code, body):
        s.send_response(code); s.send_header('content-type', 'application/json'); s.end_headers()
        s.wfile.write(json.dumps(body).encode())
    def do_GET(s):
        if s.path == '/_calls': return s.reply(200, calls)
        parts = s.path.strip('/').split('/')
        if len(parts) == 3 and parts[0] == 'projects' and parts[2] == 'status' and parts[1] in STATUS:
            return s.reply(200, {"projectName": parts[1], "acceptingEnrolment": STATUS[parts[1]], "tags": []})
        s.reply(404, {"error": "not found"})
    def do_POST(s):
        body = json.loads(s.rfile.read(int(s.headers.get('content-length') or 0)) or b'null')
        calls.append({"path": s.path, "auth": s.headers.get('authorization'), "body": body})
        if s.path == '/users': return s.reply(201, {"id": "rsa-user-1"})
        if s.path == '/registrations': return s.reply(201, {"token": "t", "secret": "s"})
        s.reply(404, {"error": "not found"})
    def log_message(*a): pass
http.server.HTTPServer(('127.0.0.1', 47154), H).serve_forever()
