const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const axios = require('axios');
const router = require('../routes/chatbot');

test('chatbot validates input, reports missing configuration, and calls AI providers', async () => {
    const original = { gemini: process.env.GEMINI_API_KEY, openai: process.env.OPENAI_API_KEY, post: axios.post };
    const app = express();
    app.use(express.json());
    app.use('/api', router);
    const server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    const send = body => fetch(`http://127.0.0.1:${server.address().port}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    try {
        process.env.GEMINI_API_KEY = 'your_gemini_api_key_here';
        process.env.OPENAI_API_KEY = '';
        assert.equal((await send({ message: '' })).status, 400);
        assert.equal((await send({ message: 'x'.repeat(2001) })).status, 400);
        assert.equal((await send({ message: 'Tư vấn giày' })).status, 503);
        process.env.GEMINI_API_KEY = 'test-key';
        axios.post = async (url, body, config) => {
            assert.match(url, /generativelanguage.googleapis.com/);
            assert.equal(config.headers['x-goog-api-key'], 'test-key');
            assert.equal(body.contents[0].role, 'user');
            assert.equal(body.contents[1].role, 'model');
            assert.equal(body.contents[2].parts[0].text, 'Tư vấn giày');
            return { data: { candidates: [{ content: { parts: [{ text: 'Bạn cần giày chạy bộ hay đi chơi?' }] } }] } };
        };
        const result = await send({ message: 'Tư vấn giày', history: [{ role: 'user', content: 'Chào' }, { role: 'assistant', content: 'Xin chào' }] });
        assert.equal(result.status, 200);
        assert.equal((await result.json()).reply, 'Bạn cần giày chạy bộ hay đi chơi?');
        process.env.GEMINI_API_KEY = '';
        process.env.OPENAI_API_KEY = 'test-openai';
        axios.post = async (url, body) => {
            assert.equal(url, 'https://api.openai.com/v1/chat/completions');
            assert.equal(body.messages[0].role, 'system');
            return { data: { choices: [{ message: { content: 'Xin chào từ AI' } }] } };
        };
        assert.equal((await (await send({ message: 'Chào' })).json()).reply, 'Xin chào từ AI');
        axios.post = async () => { throw { response: { status: 401 }, message: 'secret-key' }; };
        const failed = await send({ message: 'Chào' });
        assert.equal(failed.status, 502);
        assert.doesNotMatch(JSON.stringify(await failed.json()), /secret-key/);
    } finally {
        axios.post = original.post;
        for (const [key, value] of [['GEMINI_API_KEY', original.gemini], ['OPENAI_API_KEY', original.openai]]) {
            if (value === undefined) delete process.env[key];
            else process.env[key] = value;
        }
        await new Promise(resolve => server.close(resolve));
    }
});
