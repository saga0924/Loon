// 工银e生活每日签到（改写版）
// 作者：許諾（原版）；改写：Muse
//
// 原版签到接口 icbc1.wlphp.com:8444/js/api/index/signIn 已失效。
// 新接口：GET https://chp.icbc.com.cn/bmcs/api-bmcs/h5/lotRec/signIn
// （H5 活动页的签到接口，参数在 URL 查询串里，鉴权靠 Cookie）。
// 本脚本重放抓取时保存的完整 URL + 请求头，不硬编码任何参数。
// 接口返回格式：{returnCode, returnMsg, data}，returnCode == 0 为成功。

const cookieName = '工商e生活签到'

const urlKey = 'chen_url_icbc'

const headerKey = 'chen_header_icbc'

const chen = init()

let urlVal = chen.getdata(urlKey)
let headerVal = chen.getdata(headerKey)

sign()

function sign() {
    if (!urlVal || !headerVal) {
        chen.msg(cookieName, '签到结果: 未抓取', '请先打开「工银e生活」进签到页停留几秒，等收到 Cookie 获取成功通知后再试')
        chen.done()
        return
    }

    let headers = {}
    try { headers = JSON.parse(headerVal) } catch (e) {}

    let url = {url: urlVal, headers: headers}

    chen.get(url, (error, response, data) => {
        chen.log(`${cookieName}, data: ${data}`)

        if (error) {
            chen.msg(cookieName, '签到结果: 失败', `请求出错: ${error}`)
            chen.done()
            return
        }

        let result = null
        try { result = JSON.parse(data) } catch (e) {}

        if (!result) {
            chen.msg(cookieName, '签到结果: 失败', `返回不是 JSON: ${(data || '').slice(0, 200)}`)
            chen.done()
            return
        }

        let subTitle = ``
        let detail = ``

        // 新接口：returnCode == 0 成功（数字或字符串都算）
        if (+result.returnCode === 0) {
            subTitle = `签到结果: 成功`
            let d = result.data
            let dText = ''
            try { dText = (typeof d === 'string') ? d : JSON.stringify(d) } catch (e) { dText = '' }
            if (dText && dText.length > 200) dText = dText.slice(0, 200) + '…'
            detail = result.returnMsg ? `${result.returnMsg}` : ''
            if (dText && dText !== '{}' && dText !== 'null') detail += (detail ? `\n` : ``) + dText
            if (!detail) detail = `签到成功`
        } else if (result.returnCode !== undefined) {
            subTitle = `签到结果: 失败`
            detail = `returnCode: ${result.returnCode}，说明: ${result.returnMsg || ''}`
        } else {
            // 兼容老格式 RETCODE（以防接口又变回去）
            if (result.RETCODE == 0) {
                subTitle = `签到结果: 成功`
                detail = `获得：${result.DATA.signinScore}积分，总积分${result.DATA.score},连续签到：${result.DATA.signinDays}天`
            } else if (result.RETCODE == 81000004) {
                subTitle = `签到结果: 成功 (重复签到)`
                detail = `说明: ${result.DATA}`
            } else {
                subTitle = `签到结果: 失败`
                detail = `说明: ${result.errmsg || JSON.stringify(result).slice(0, 200)}`
            }
        }

        chen.msg(cookieName, subTitle, detail)

        chen.done()
    })
}

function init() {
    isSurge = () => {
      return undefined === this.$httpClient ? false : true
    }

    isQuanX = () => {
      return undefined === this.$task ? false : true
    }

    getdata = (key) => {
      if (isSurge()) return $persistentStore.read(key)
      if (isQuanX()) return $prefs.valueForKey(key)
    }

    setdata = (key, val) => {
      if (isSurge()) return $persistentStore.write(key, val)
      if (isQuanX()) return $prefs.setValueForKey(key, val)
    }

    msg = (title, subtitle, body) => {
      if (isSurge()) $notification.post(title, subtitle, body)
      if (isQuanX()) $notify(title, subtitle, body)
    }

    log = (message) => console.log(message)

    get = (url, cb) => {
      if (isSurge()) {
        $httpClient.get(url, cb)
      }

      if (isQuanX()) {
        url.method = 'GET'
        $task.fetch(url).then((resp) => cb(null, {}, resp.body))
      }
    }

    post = (url, cb) => {
      if (isSurge()) {
        $httpClient.post(url, cb)
      }

      if (isQuanX()) {
        url.method = 'POST'
        $task.fetch(url).then((resp) => cb(null, {}, resp.body))
      }
    }

    done = (value = {}) => {
      $done(value)
    }

    return { isSurge, isQuanX, msg, log, getdata, setdata, get, post, done }
}

chen.done()
