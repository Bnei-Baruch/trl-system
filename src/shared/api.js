import log from "loglevel";
import {STRDB_BACKEND} from "./consts";
import {kc} from "../components/UserManager";

const makeOptions = (method, payload) => {
    const options = {method, headers: {}};
    if (kc.token) options.headers.Authorization = `Bearer ${kc.token}`;
    if (payload) {
        options.body = JSON.stringify(payload);
        options.headers["Content-Type"] = "application/json";
    }
    return options;
};

const logAndParse = (action, fetchPromise) =>
    fetchPromise
        .then(response => {
            if (!response.ok) throw Error(response.statusText);
            return response.json();
        })
        .catch(err => {
            log.error(`[api] ${action} error`, err);
            return Promise.reject(err);
        });

// Ask strdb which streaming janus server this user should watch from.
// Response: {server: "<janus name>", ...}
export const fetchStrServer = (user) =>
    logAndParse("fetch str server", fetch(`${STRDB_BACKEND}/server`, makeOptions("POST", user)));
