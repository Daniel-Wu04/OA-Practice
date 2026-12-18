import type { Card } from '@lp/shared';

export const networking: Card[] = [
  {
    id: 'net-tcp-vs-udp',
    topic: 'networking',
    question: 'How does TCP differ from UDP?',
    answer:
      'TCP sets up a connection and delivers data reliably and in order, resending anything lost.\nUDP sends independent packets with no delivery or ordering guarantee and less overhead, which suits live calls and games.\nNeither encrypts by itself (TLS, the layer HTTPS adds, does that), and email runs over TCP.',
    right: 'TCP is reliable and ordered; UDP guarantees neither',
    wrong: [
      'UDP is reliable and ordered; TCP guarantees neither',
      'TCP is for web pages; UDP is for email',
      'TCP encrypts its data; UDP sends it as plain text',
    ],
  },
  {
    id: 'net-tf-udp-order',
    topic: 'networking',
    question: 'True or false: UDP guarantees that packets arrive in the order they were sent.',
    answer:
      'False.\nUDP packets can arrive out of order, twice or not at all; an application that needs order must number the packets itself or use TCP.',
    right: 'False',
    wrong: ['True'],
  },
  {
    id: 'net-tcp-handshake',
    topic: 'networking',
    question: 'Which messages open a TCP connection, and in what order?',
    answer:
      'SYN, SYN-ACK, ACK: the three-way handshake.\nThe client sends SYN (synchronise, with its starting sequence number), the server replies SYN-ACK (its own SYN plus an acknowledgement), and the client answers ACK.\nFIN comes later, to close the connection.',
    right: 'SYN, SYN-ACK, ACK',
    wrong: ['SYN, ACK, SYN-ACK', 'SYN, ACK', 'SYN, FIN, ACK'],
  },
  {
    id: 'net-http-methods',
    topic: 'networking',
    question: 'Which HTTP method reads a resource without changing it?',
    answer:
      'GET.\nGET reads, POST creates, PUT replaces, DELETE removes.\nBecause GET should change nothing on the server, its responses can safely be cached.',
    right: 'GET',
    wrong: ['POST', 'PUT', 'DELETE'],
  },
  {
    id: 'net-http-status-classes',
    topic: 'networking',
    question: 'What does an HTTP status code in the 5xx range tell the client?',
    answer:
      'The server failed to fulfil an apparently valid request: the fault is on the server\u2019s side, as in 500 Internal Server Error.\nThe classes: 2xx success (200 OK), 3xx redirect, 4xx client error (404 Not Found), 5xx server error.',
    right: 'The server failed to handle a valid request',
    wrong: [
      'The request itself was invalid or not allowed',
      'The resource has moved to another address',
      'The request worked and the result follows',
    ],
  },
  {
    id: 'net-https',
    topic: 'networking',
    question: 'What does HTTPS add to HTTP?',
    answer:
      'TLS (Transport Layer Security): it encrypts the traffic so others on the network cannot read or alter it, and the server\u2019s certificate lets the client check it is the real server.\nPlain HTTP already gets reliable, in-order delivery from the transport underneath, usually TCP.',
    right: 'TLS encryption and a check of the server\u2019s identity',
    wrong: [
      'Compression of every page so that it loads faster',
      'A user login that is required before any page loads',
      'Reliable, in-order delivery that plain HTTP does not have',
    ],
  },
  {
    id: 'net-ip-vs-port',
    topic: 'networking',
    question: 'What do an IP address and a port number each identify?',
    answer:
      'An IP address identifies a machine on the network; a port number identifies which program on that machine gets the data.\nExample: a web server usually listens on port 443 for HTTPS and 80 for plain HTTP.',
    right: 'IP: the machine; port: the program on it',
    wrong: [
      'IP: the program; port: the machine it runs on',
      'IP: the website; port: one page on it',
      'IP: the router; port: a socket on it',
    ],
  },
  {
    id: 'net-tf-http-stateless',
    topic: 'networking',
    question:
      'True or false: HTTP is stateless; each request is handled without the server remembering earlier ones, unless the application adds cookies or tokens.',
    answer:
      'True.\nThe protocol keeps no memory between requests; a login lasts across pages only because each request carries a cookie or token that the server checks.',
    right: 'True',
    wrong: ['False'],
  },
];
