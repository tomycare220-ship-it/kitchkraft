const os = require('node:os');

process.geteuid = () => 0;
os.userInfo = () => ({
  username: 'local',
  uid: -1,
  gid: -1,
  shell: null,
  homedir: process.env.USERPROFILE || process.cwd(),
});
