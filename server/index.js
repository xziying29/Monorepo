const app = require('./src/app');
const { DB_PATH } = require('./src/db/init');

const PORT = process.env.PORT || 3001;

app.listen(PORT, () => {
  console.log(`服务器运行在 http://localhost:${PORT}`);
  console.log(`数据库路径: ${DB_PATH}`);
});
