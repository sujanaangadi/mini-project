require('dotenv').config();
module.exports=require('mysql2/promise').createPool({host:process.env.DB_HOST||'localhost',port:+(process.env.DB_PORT||3306),user:process.env.DB_USER||'root',password:process.env.DB_PASSWORD||'',database:process.env.DB_NAME||'gatetrack',waitForConnections:true,connectionLimit:20,queueLimit:0});
