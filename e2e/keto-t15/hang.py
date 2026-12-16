# Accepts connections and never answers: simulates a hung Kratos.
import socket
s=socket.socket();s.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1);s.bind(("127.0.0.1",47157));s.listen(50)
c=[]
while True: c.append(s.accept()[0])
