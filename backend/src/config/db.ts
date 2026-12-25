import pg from "pg";

const pool = new pg.Pool({
    user: "postgres",
    password: "0305",
    host: "localhost",
    port: 5432,
    database: "hookrelay"
});

export default pool;