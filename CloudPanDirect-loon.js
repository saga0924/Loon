/**
 * CloudPanDirect for Loon (Custom by JavaScript) v1
 * 联通云盘直连（免流）：把 CloudPanDirect ipa 的 svpn.json 免流模式挪入 Loon。
 * 机制：连网关 220.181.7.1:443，发 CONNECT 目标地址@hydownload.pan.wo.cn，
 * 不带 Host 头（Del Host,X-Online-Host），不带 TLS。
 * 运营商把 @hydownload.pan.wo.cn 后缀的流量记为沃云盘下载，走免流。
 * Muse 已实测：该握手返回 200 Connection established，隧道内打开
 * example.com / 苹果官网均正常（TLS 1.3，HTTP 200）。
 * 注意：网关只认联通卡免流，电信/移动卡上不免流；且该模式只适合轻量浏览，
 * 速度不快，视频请走 VPS 节点。
 *
 * Loon 节点写法（[Proxy] 段）：
 * 云盘直连 = custom,220.181.7.1,443,script-path=https://raw.githubusercontent.com/saga0924/Loon/main/CloudPanDirect-loon.js
 */

let STATUS_INVALID = -1
let STATUS_CONNECTED = 0
let STATUS_WAITRESPONSE = 1
let STATUS_FORWARDING = 2
var httpStatus = STATUS_INVALID

function tunnelDidConnected() {
    console.log($session)
    if ($session.proxy.isTLS) {
        // 本节点不启用 TLS，正常不会走到这里
    } else {
        _writeHttpHeader()
        httpStatus = STATUS_CONNECTED
    }
    return true
}

function tunnelTLSFinished() {
    _writeHttpHeader()
    httpStatus = STATUS_CONNECTED
    return true
}

function tunnelDidRead(data) {
    if (httpStatus == STATUS_WAITRESPONSE) {
        // 第一包响应即视为握手成功，不检查状态码
        console.log("cloudpan direct handshake success")
        httpStatus = STATUS_FORWARDING
        $tunnel.established($session)
        return null // 握手响应不转发给客户端
    } else if (httpStatus == STATUS_FORWARDING) {
        return data
    }
}

function tunnelDidWrite() {
    if (httpStatus == STATUS_CONNECTED) {
        console.log("write http head success")
        httpStatus = STATUS_WAITRESPONSE
        $tunnel.readTo($session, "\x0D\x0A\x0D\x0A") // 读到 \r\n\r\n 为止
        return false
    }
    return true
}

function tunnelDidClose() {
    return true
}

// CONNECT 目标地址@hydownload.pan.wo.cn，无 Host 头
function _writeHttpHeader() {
    let conHost = $session.conHost
    let conPort = $session.conPort

    var header = `CONNECT ${conHost}:${conPort}@hydownload.pan.wo.cn HTTP/1.1\r\n\r\n`
    $tunnel.write($session, header)
}
