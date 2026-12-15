const router = require('express').Router();
const axios = require('axios');
const rateLimit = require('express-rate-limit');
const Product = require('../models/Product');
const { loadStaticProducts } = require('../utils/productUtils');
const { configuredValue } = require('../utils/config');
const path = require('path');

router.post('/chat', rateLimit({ windowMs: 60000, limit: 15, message: { message: 'Bạn gửi quá nhiều tin nhắn, vui lòng thử lại sau.' } }), async (req, res) => {
    const message = req.body?.message;
    if (typeof message !== 'string' || !message.trim() || message.length > 2000) {
        return res.status(400).json({ success: false, message: 'Vui lòng nhập tin nhắn từ 1 đến 2000 ký tự.' });
    }
    const geminiKey = configuredValue(process.env.GEMINI_API_KEY);
    const openaiKey = configuredValue(process.env.OPENAI_API_KEY);
    if (!geminiKey && !openaiKey) {
        return res.status(503).json({ success: false, message: 'Chatbot AI chưa được cấu hình. Cần thiết lập GEMINI_API_KEY hoặc OPENAI_API_KEY trên máy chủ.' });
    }
    try {
        const live = Product.db.readyState === 1;
        const products = live
            ? await Product.find().select('title title_vi price salePrice saleEndDate brand category inventory').limit(60).lean()
            : loadStaticProducts(path.join(__dirname, '..')).slice(0, 60);
        const system = `Bạn là trợ lý tư vấn giày FitShoes. Trả lời ngắn gọn bằng ngôn ngữ khách dùng. Chỉ tư vấn, không thay đổi dữ liệu hay thực hiện đơn hàng. Khách phải đăng nhập để đặt hàng. Không bịa giá, tồn kho hoặc chính sách. Giá sale chỉ áp dụng nếu chưa hết hạn. ${live ? 'Dữ liệu sản phẩm hiện tại:' : 'Dữ liệu mẫu, không xác nhận giá hoặc tồn kho thực tế:'} ${JSON.stringify(products)}`;
        const history = Array.isArray(req.body.history) ? req.body.history.slice(-10).filter(item => item && ['user', 'assistant'].includes(item.role) && typeof item.content === 'string' && item.content.length <= 2000).map(item => ({ role: item.role, content: item.content })) : [];
        let reply;
        if (geminiKey) {
            const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
            const { data } = await axios.post(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
                systemInstruction: { parts: [{ text: system }] },
                contents: [...history.map(item => ({ role: item.role === 'assistant' ? 'model' : 'user', parts: [{ text: item.content }] })), { role: 'user', parts: [{ text: message.trim() }] }],
                generationConfig: { maxOutputTokens: 1600 }
            }, { headers: { 'x-goog-api-key': geminiKey }, timeout: 30000 });
            reply = data.candidates?.[0]?.content?.parts?.filter(part => !part.thought).map(part => part.text || '').join('');
        } else {
            const { data } = await axios.post('https://api.openai.com/v1/chat/completions', {
                model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
                messages: [{ role: 'system', content: system }, ...history, { role: 'user', content: message.trim() }]
            }, { headers: { Authorization: `Bearer ${openaiKey}` }, timeout: 30000 });
            reply = data.choices?.[0]?.message?.content;
        }
        if (!reply?.trim()) return res.status(502).json({ success: false, message: 'AI chưa trả lời được câu hỏi này. Bạn thử diễn đạt lại nhé.' });
        return res.json({ success: true, reply });
    } catch (err) {
        console.error('[Chatbot] Provider request failed:', err.response?.status || err.code || 'unknown');
        return res.status(502).json({ success: false, message: 'Không thể kết nối dịch vụ AI. Vui lòng thử lại sau hoặc kiểm tra khóa API và model trên máy chủ.' });
    }
});

module.exports = router;
