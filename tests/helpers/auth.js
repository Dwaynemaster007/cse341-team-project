const addExpect = (promise) => {
    promise.expect = async (status) => {
        const response = await promise;

        if (response.status !== status) {
            throw new Error(
                `Expected status ${status}, received ${response.status}`
            );
        }

        return response;
    };

    return promise;
};

export const getCsrfToken = async (agent, path = '/') => {
    const response = await agent.get(path);
    const match = response.text.match(
        /<meta name="csrf-token" content="([^"]+)"/
    );

    if (!match) {
        throw new Error(`CSRF token not found on ${path}`);
    }

    return match[1];
};

export const signIn = (agent, email, password) => addExpect(
    (async () => {
        const csrfToken = await getCsrfToken(agent, '/login');

        return agent.post('/login')
            .type('form')
            .send({ email, password, _csrf: csrfToken });
    })()
);

export const csrfRequest = (agent, method, url, body) => addExpect(
    (async () => {
        const csrfToken = await getCsrfToken(agent, '/');

        const req = agent[method](url)
            .set('X-CSRF-Token', csrfToken);

        return body === undefined ? req : req.send(body);
    })()
);