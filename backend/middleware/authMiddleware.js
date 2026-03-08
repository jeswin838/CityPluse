const jwt = require('jsonwebtoken');
const User = require('../models/User');

const verifyToken = async (req, res, next) => {
    try {
        let token = req.headers.authorization;
        if (!token) return res.status(401).json({ error: "Access Denied" });
        if (token.startsWith("Bearer ")) {
            token = token.split(" ")[1];
        }

        const verified = jwt.verify(token, process.env.JWT_SECRET || 'secret123');
        req.user = verified;
        next();
    } catch (err) {
        res.status(403).json({ error: "Invalid Token" });
    }
};

const checkAdminRole = async (req, res, next) => {
    try {
        const user = await User.findById(req.user.id);
        if (!user || user.role !== 'admin') {
            return res.status(403).json({ error: "Access denied. Admins only." });
        }
        next();
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

module.exports = { verifyToken, checkAdminRole };
