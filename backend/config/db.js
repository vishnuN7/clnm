const mysql = require('mysql2/promise');

const rawMysqlUrl = process.env.MYSQL_PUBLIC_URL || process.env.MYSQL_URL || process.env.DATABASE_URL || '';

// Strip unsupported `ssl-mode` query param (e.g. from Aiven/managed MySQL URLs) so mysql2 doesn't warn/throw
const mysqlUrl = (() => {
  if (!rawMysqlUrl) return '';
  try {
    const parsed = new URL(rawMysqlUrl);
    parsed.searchParams.delete('ssl-mode');
    return parsed.toString();
  } catch {
    return rawMysqlUrl;
  }
})();

const sslConfig = process.env.NODE_ENV === 'production'
  ? { rejectUnauthorized: false }
  : false;

const dateTypeCast = (field, next) => {
  if (field.type === 'DATE') {
    return field.string();
  }
  return next();
};

const poolConfig = mysqlUrl
  ? {
      uri: mysqlUrl,
      ssl: sslConfig,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      timezone: '+05:30',
      dateStrings: ['DATE'],
      typeCast: dateTypeCast
    }
  : {
      host:     process.env.DB_HOST     || process.env.MYSQLHOST     || 'localhost',
      port:     Number(process.env.DB_PORT || process.env.MYSQLPORT  || 3306),
      user:     process.env.DB_USER     || process.env.MYSQLUSER     || 'root',
      password: process.env.DB_PASSWORD || process.env.MYSQLPASSWORD || '',
      database: process.env.DB_NAME     || process.env.MYSQLDATABASE || process.env.MYSQL_DATABASE || 'cln_db',
      ssl:      sslConfig,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      timezone: '+05:30',
      dateStrings: ['DATE'],
      typeCast: dateTypeCast
    };

const pool = mysql.createPool(poolConfig);

// Force every connection to use IST (Indian Standard Time)
pool.on('connection', (connection) => {
  connection.query("SET time_zone = '+05:30'");
});

pool.getConnection()
  .then(conn => {
    console.log('✅ MySQL connected successfully');
    conn.release();
  })
  .catch(err => {
    console.error('MySQL connection failed:', err.message);
    console.error('   → Make sure DB credentials and SSL settings are correct');
  });

module.exports = pool;