import React, { Component } from 'react';
import { Segment } from 'semantic-ui-react';
import './Stream.css'
import log from "loglevel";
import {StreamingPlugin} from "../../lib/streaming-plugin";
import {JanusMqtt} from "../../lib/janus-mqtt";
import {fetchStrServer} from "../../shared/api";
import {cloneStream} from "../../shared/tools";


class MerkazStream extends Component {

    state = {
        janus: null,
        videostream: null,
        audiostream1: null,
        audiostream2: null,
        audio: null,
        videos: Number(localStorage.getItem("video")) || 1,
        audios1: Number(localStorage.getItem("lang_trl1")) || 15,
        audios2: Number(localStorage.getItem("lang_trl2")) || 15,
        room: Number(localStorage.getItem("room")) || null,
        str1_muted: true,
        str2_muted: true,
        mixvolume: null,
        user: null,
        talking: null,
    };

    _session = 0;
    _reconnect_timer = null;

    componentWillUnmount() {
        this.exitJanus();
    };

    exitJanus = () => {
        this._session++;
        clearTimeout(this._reconnect_timer);
        const {janus, videostream, audiostream1, audiostream2} = this.state;
        if(janus) {
            if(videostream) janus.detach(videostream);
            if(audiostream1) janus.detach(audiostream1);
            if(audiostream2) janus.detach(audiostream2);
            // Destroy only our own streaming session, TRL janus is owned by the client
            if(janus !== this.props.janus) janus.destroy();
        }
        this.setState({janus: null, videostream: null, audiostream1: null, audiostream2: null,
            video_stream: null, audio_stream1: null, audio_stream2: null});
    };

    initJanus = () => {
        const session = ++this._session;
        const {user, janus: trl_janus} = this.props;
        fetchStrServer(user).then(data => {
            if(!data?.server) throw new Error("No server in strdb response");
            log.info("[stream] Got str server: ", data.server);
            return this.initStrJanus(data.server, session);
        }).catch(err => {
            log.error("[stream] Failed to get str server, fallback to TRL janus: ", err);
            return trl_janus;
        }).then(janus => {
            if(session !== this._session || !janus) {
                // Room was exited while we were connecting
                if(janus && janus !== trl_janus) janus.destroy();
                return;
            }
            this.setState({janus});
            //this.initVideoStream(janus);
            this.initAudioStream(janus,1);
            this.initAudioStream(janus,2);
        });
    };

    initStrJanus = (srv, session) => {
        const {user} = this.props;
        const janus = new JanusMqtt(user, srv);
        janus.onStatus = (srv, status) => {
            if(status === "online" || session !== this._session) return;
            log.warn("[stream] Str janus " + srv + " status: " + status + ", reconnecting...");
            this.exitJanus();
            this._reconnect_timer = setTimeout(() => this.initJanus(), 7000);
        };
        return janus.init().then(() => janus);
    };

    initVideoStream = (janus) => {
        let videostream = new StreamingPlugin();
        janus.attach(videostream).then(() => {
            this.setState({videostream});
            videostream.watch(11).then(stream => {
                let video = this.refs.remoteVideo;
                if(video) video.srcObject = stream;
            })
        })
    };

    initAudioStream = (janus,trl) => {
        if(trl === 1) {
            let audiostream1 = new StreamingPlugin();
            let {audios1} = this.state;
            janus.attach(audiostream1).then(() => {
                this.setState({audiostream1});
                audiostream1.watch(audios1).then(stream => {
                    let audio = this.refs.remoteAudio1;
                    if(audio) audio.srcObject = stream;
                    this.setState({audio_stream1: stream});
                    cloneStream(stream, 1, true);
                })
            })
        }
        if(trl === 2) {
            let audiostream2 = new StreamingPlugin();
            let {audios2} = this.state;
            janus.attach(audiostream2).then(() => {
                this.setState({audiostream2});
                audiostream2.watch(audios2).then(stream => {
                    let audio = this.refs.remoteAudio2;
                    if(audio) audio.srcObject = stream;
                    this.setState({audio_stream2: stream});
                    cloneStream(stream, 2, true);
                })
            })
        }
    };

    setVideo = (videos) => {
        this.setState({videos});
        this.state.videostream.switch(videos);
        localStorage.setItem("video", videos);
    };

    setAudio = (audios,options,trl) => {
        if(trl === 1) {
            let text = options.filter(k => k.value === audios)[0].text;
            this.setState({audios1: audios});
            this.state.audiostream1.switch(audios);
            localStorage.setItem("lang_trl1", audios);
            localStorage.setItem("langtext_trl1", text);
        }
        if(trl === 2) {
            let text = options.filter(k => k.value === audios)[0].text;
            this.setState({audios2: audios});
            this.state.audiostream2.switch(audios);
            localStorage.setItem("lang_trl2", audios);
            localStorage.setItem("langtext_trl2", text);
        }
    };

    setAudioOut = (d,t) => {
        if(t === 1) {
            window["out"+t].setSinkId(d)
        }
        if(t === 2) {
            window["out"+t].setSinkId(d)
        }
    }

    setVolume = (value,trl) => {
        window["out"+trl].volume = value;
    };

    audioMute = (trl) => {
        if(trl === 1) {
            const {audio_stream1,str1_muted} = this.state;
            this.setState({str1_muted: !str1_muted});
            window["out"+trl].muted = !str1_muted;
        }
        if(trl === 2) {
            const {audio_stream2,str2_muted} = this.state;
            this.setState({str2_muted: !str2_muted});
            window["out"+trl].muted = !str2_muted;
        }
    };

    toggleFullScreen = () => {
        let vid = this.refs.remoteVideo;
        if(vid.requestFullScreen){
            vid.requestFullScreen();
        } else if(vid.webkitRequestFullScreen){
            vid.webkitRequestFullScreen();
        } else if(vid.mozRequestFullScreen){
            vid.mozRequestFullScreen();
        }
    };

    videoMute = (video) => {
        const {janus} = this.state;
        if(!janus) return;
        if(video) {
            this.initVideoStream(janus);
        } else {
            janus.detach(this.state.videostream)
            this.setState({videostream: null, video_stream: null});
        }
    };


    render() {

        const {str1_muted,str2_muted} = this.state;

        return (
            <Segment textAlign='center'>
                {this.props.video ?
                <div className='video'>
                    <video ref="remoteVideo"
                           id="remoteVideo"
                           width="450"
                           height="250"
                           autoPlay={true}
                           controls={false}
                           muted={true}
                           playsInline={true}/>
                </div> : ""}
                <audio ref="remoteAudio1"
                       id="remoteAudio1"
                       autoPlay={true}
                       controls={false}
                       muted={true}
                       playsInline={true}/>
                <audio ref="remoteAudio2"
                       id="remoteAudio2"
                       autoPlay={true}
                       controls={false}
                       muted={true}
                       playsInline={true}/>
            </Segment>
        )
    }
}

export default MerkazStream;
