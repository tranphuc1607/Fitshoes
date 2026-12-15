function configuredValue(value) {
    const text = String(value || '').trim();
    return text && !/your_|placeholder|_here/i.test(text) ? text : '';
}

module.exports = { configuredValue };
