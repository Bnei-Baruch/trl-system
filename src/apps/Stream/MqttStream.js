import React, { Component } from 'react';
import { Segment } from 'semantic-ui-react';
import './Stream.css'
import log from "loglevel";
import {StreamingPlugin} from "../../lib/streaming-plugin";
import {JanusMqtt} from "../../lib/janus-mqtt";
import {fetchStrServer} from "../../shared/api";


class MqttStream extends Component {

    state = {
        janus: null,
        videostream: null,
        audiostream: null,
        trlstream: null,
        datastream: null,
        audio: null,
        videos: Number(localStorage.getItem("video")) || 1,
        audios: Number(localStorage.getItem("lang")) || 15,
        room: Number(localStorage.getItem("room")) || null,
        str_muted: true,
        trl_muted: true,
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
        const {janus, videostream, audiostream, trlstream} = this.state;
        if(janus) {
            if(videostream) janus.detach(videostream);
            if(audiostream) janus.detach(audiostream);
            if(trlstream) janus.detach(trlstream);
            // Destroy only our own streaming session, TRL janus is owned by the client
            if(janus !== this.props.janus) janus.destroy();
        }
        this.setState({janus: null, videostream: null, audiostream: null, trlstream: null,
            video_stream: null, audio_stream: null, trlaudio_stream: null});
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
            this.initVideoStream(janus);
            this.initAudioStream(janus);
            this.initTranslationStream(janus, this.props.trl_stream);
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

    initAudioStream = (janus) => {
        let audiostream = new StreamingPlugin();
        let {audios} = this.state;
        janus.attach(audiostream).then(() => {
            this.setState({audiostream});
            audiostream.watch(audios).then(stream => {
                let audio = this.refs.remoteAudio;
                if(audio) audio.srcObject = stream;
                this.setState({audio_stream: stream});
            })
        })
    };

    initTranslationStream = (janus, streamId) => {
        let trlstream = new StreamingPlugin();
        janus.attach(trlstream).then(() => {
            this.setState({trlstream});
            trlstream.watch(streamId).then(stream => {
                let audio = this.refs.trlAudio;
                if(audio) audio.srcObject = stream;
                this.setState({trlaudio_stream: stream});
            })
        })
    };

    setVideo = (videos) => {
        this.setState({videos});
        this.state.videostream.switch(videos);
        localStorage.setItem("video", videos);
    };

    setAudio = (audios,options) => {
        let text = options.filter(k => k.value === audios)[0].text;
        this.setState({audios});
        this.state.audiostream.switch(audios);
        localStorage.setItem("lang", audios);
        localStorage.setItem("langtext", text);
    };

    switchTrl = (id) => {
        this.state.audiostream.switch(id);
        this.setState({audios: id});
    }

    setVolume = (value,trl) => {
        trl ? this.refs.trlAudio.volume = value : this.refs.remoteAudio.volume = value;
    };

    audioMute = (trl) => {
        if(trl) {
            const {trlaudio_stream,trl_muted} = this.state;
            this.setState({trl_muted: !trl_muted});
            trlaudio_stream.getAudioTracks()[0].enabled = trl_muted;
        } else {
            const {audio_stream,str_muted} = this.state;
            this.setState({str_muted: !str_muted});
            audio_stream.getAudioTracks()[0].enabled = str_muted;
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

        const {str_muted,trl_muted} = this.state;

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
                <audio ref="remoteAudio"
                       id="remoteAudio"
                       autoPlay={true}
                       controls={false}
                       muted={str_muted}
                       playsInline={true}/>
                <audio ref="trlAudio"
                       id="trlAudio"
                       autoPlay={true}
                       controls={false}
                       muted={trl_muted}
                       playsInline={true}/>
            </Segment>
        )
    }
}

export default MqttStream;
