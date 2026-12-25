// Stand-in for Node crypto in a tab: the packages that ask for it (tweetnacl, brorand) use the browser own crypto first.
module.exports = {};
