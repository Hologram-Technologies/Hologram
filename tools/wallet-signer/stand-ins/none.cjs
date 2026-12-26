// Stand-in for net, tls and the Ledger client: a tab has no raw sockets and this trial has no hardware wallet.
const no = () => { throw new Error("not available in a browser tab"); };
module.exports = { connect: no, createConnection: no, Socket: class { constructor() { no(); } }, TLSSocket: class { constructor() { no(); } } };
