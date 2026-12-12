import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  type DatabaseFirstMenuProps,
  type DatabaseMenuItemProps,
  InvalidFirstMenuItem,
  InvalidPageMenuItem,
  PublicCommonPlugins,
  type PublicRouteMenuProps,
  ResidentPluginName,
  databaseConvertData,
  getPublicRouteMenu,
  getSecurityExpertLeftMenu,
} from '@/routes/newRoute'
import { ExtraMenu, OrdinaryMenu } from './ExtraMenu'

import { YakitButton } from '@/components/yakitUI/YakitButton/YakitButton'
import { MenuMode } from './MenuMode'
import { useMemoizedFn } from 'ahooks'
import { MenuPlugin } from './MenuPlugin'
import { yakitNotify } from '@/utils/notification'
import { useStore } from '@/store'
import {
  type EnhancedPublicRouteMenuProps,
  publicConvertDatabase,
  publicExchangeProps,
  publicUnionMenus,
  menusConvertKey,
  type DownloadOnlinePluginByScriptNamesResponse,
  routeConvertKey,
} from './utils'
import { CodeGV, RemoteGV } from '@/yakitGV'
import type { YakScript } from '@/pages/invoker/schema'
import { YakitModalConfirm } from '@/components/yakitUI/YakitModal/YakitModalConfirm'
import { getRemoteValue } from '@/utils/kv'
import { grpcFetchLocalPluginDetail } from '@/utils/pluginHub/grpc'

import classNames from 'classnames'
import styles from './PublicMenu.module.scss'
import { YakitRoute } from '@/enums/yakitRoute'
import { usePluginToId } from '@/store/publicMenu'
import { useI18nNamespaces } from '@/i18n/useI18nNamespaces'
import { JSONParseLog } from '@/utils/tool'
import { isCommunityYakit } from '@/utils/envfile'
import { useSoftMode, YakitModeEnum } from '@/store/softMode'
import { ManagementTab } from '@/components/managementTab'
import { useMenuHeight } from '@/store/menuHeight'
import { MenuCollapseIcon } from '@/components/layout/MenuCollapseIcon'
import { Tooltip } from 'antd'
import { PublicMitmIcon } from '@yakit-libs/yakit-ui-icons/oldicon/PublicMitmIcon'
import { PublicScanPortIcon } from '@yakit-libs/yakit-ui-icons/oldicon/PublicScanPortIcon'
import { PublicBatchPluginIcon } from '@yakit-libs/yakit-ui-icons/oldicon/PublicBatchPluginIcon'
import { PublicReverseServerIcon } from '@yakit-libs/yakit-ui-icons/oldicon/PublicReverseServerIcon'
import { PublicReportIcon } from '@yakit-libs/yakit-ui-icons/oldicon/PublicReportIcon'
import { PublicAuditCodeIcon } from '@yakit-libs/yakit-ui-icons/oldicon/PublicAuditCodeIcon'
import { PublicAIAgentIcon } from '@yakit-libs/yakit-ui-icons/oldicon/PublicAIAgentIcon'
import { PublicWebFuzzerIcon } from '@yakit-libs/yakit-ui-icons/oldicon/PublicWebFuzzerIcon'

const modeIcons: Record<string, React.ReactNode> = {
  渗透测试: <PublicMitmIcon color="currentColor" />,
  安全工具: <PublicScanPortIcon color="currentColor" />,
  插件: <PublicBatchPluginIcon color="currentColor" />,
  反连: <PublicReverseServerIcon color="currentColor" />,
  数据库: <PublicReportIcon color="currentColor" />,
  代码审计: <PublicAuditCodeIcon color="currentColor" />,
  AI: <PublicAIAgentIcon color="currentColor" />,
}
const getModeIcon = (label: string) => modeIcons[label] || <PublicWebFuzzerIcon color="currentColor" />

const { ipcRenderer } = window.require('electron')

/**
 * @name Route信息(用于打开页面)
 * @property route-页面的路由
 * @property pluginId-插件id(本地)
 * @property pluginName-插件名称
 */
export interface RouteToPageProps {
  route: YakitRoute
  pluginId?: number
  pluginName?: string
}
interface PublicMenuProps {
  onMenuSelect: (route: RouteToPageProps) => void
  setRouteToLabel: (data: Map<string, string>) => void
}

const PublicMenu: React.FC<PublicMenuProps> = React.memo((props) => {
  const { onMenuSelect, setRouteToLabel } = props
  const { t } = useI18nNamespaces(['layout', 'yakitRoute', 'yakitUi'])
  const isMenuVisible = useMenuHeight((state) => state.isMenuVisible)
  const isMenuVisibilityLoading = useMenuHeight((state) => state.isMenuVisibilityLoading)
  const toggleMenuVisibility = useMenuHeight((state) => state.toggleMenuVisibility)
  // 登录用户状态信息
  const { userInfo } = useStore()
  // 菜单模式
  const { softMode } = useSoftMode()
  // 本地菜单数据
  const defaultMenu = useMemo(() => publicExchangeProps(getPublicRouteMenu(softMode)), [softMode])
  // 本地常用插件数据
  const defaultPluginMenu = useMemo(() => publicExchangeProps(PublicCommonPlugins), [])

  // 组件初始化的标志位
  const isInitRef = useRef<boolean>(true)

  // 安全工具内4个插件的对应插件id
  const [pluginToId, setPluginToId] = useState<Record<ResidentPluginName, number>>({
    [ResidentPluginName.SubDomainCollection]: 0,
    [ResidentPluginName.BasicCrawler]: 0,
    [ResidentPluginName.DirectoryScanning]: 0,
  })
  const { setNewPluginToId } = usePluginToId()

  const [loading, setLoading] = useState<boolean>(false)
  // 常用插件菜单
  const [pluginMenu, setPluginMenu] = useState<EnhancedPublicRouteMenuProps[]>([...defaultPluginMenu])

  const [activeMenu, setActiveMenu] = useState<number>(0)
  useEffect(() => {
    setActiveMenu(0)
  }, [softMode])

  const routeToName = useRef<Map<string, string>>(new Map<string, string>())
  useEffect(() => {
    getRouteToName()
  }, [defaultMenu, pluginMenu])
  /** 记录菜单项对应的展示名(供外界使用) */
  const getRouteToName = useMemoizedFn(() => {
    const names = menusConvertKey(defaultMenu)
    names.forEach((value, key) => routeToName.current.set(key, value))
    const pluginNames = menusConvertKey(pluginMenu)
    pluginNames.forEach((value, key) => routeToName.current.set(key, value))
    setRouteToLabel(routeToName.current)
  })

  // 获取 基础工具菜单下的4个插件 是否存在于本地库内
  const fetchPluginToolInfo = useMemoizedFn(() => {
    /** 基础工具菜单下的4个插件 */
    const pluginTool = [
      ResidentPluginName.SubDomainCollection,
      ResidentPluginName.BasicCrawler,
      ResidentPluginName.DirectoryScanning,
    ]
    ipcRenderer
      .invoke('QueryYakScriptByNames', { YakScriptName: pluginTool })
      .then((res: { Data: YakScript[] }) => {
        const { Data } = res
        const info: Record<string, number> = {}
        for (const item of Data) info[item.ScriptName] = +(item.Id || 0) || 0
        const pluginToIds: Record<string, number> = {}
        for (const name of pluginTool) pluginToIds[name] = info[name] || 0
        setPluginToId(pluginToIds)
        setNewPluginToId(pluginToIds)
      })
      .catch((err) => {})
  })

  useEffect(() => {
    fetchPluginToolInfo()
    fetchCommonPlugins()
    ipcRenderer.on('refresh-public-menu-callback', (e) => {
      fetchPluginToolInfo()
      fetchCommonPlugins()
    })
    return () => {
      ipcRenderer.removeAllListeners('refresh-public-menu-callback')
    }
  }, [])
  /** 获取数据库保存的常用插件列表数据 */
  const fetchCommonPlugins = useMemoizedFn(() => {
    setLoading(true)
    ipcRenderer
      .invoke('GetAllNavigationItem', { Mode: CodeGV.PublicMenuModeValue })
      .then((res: { Data: DatabaseFirstMenuProps[] }) => {
        // 没有考虑过滤系统删除的内定页面，因为public版本的可自定义菜单均为插件
        const database = databaseConvertData(res.Data || [])
        const caches: DatabaseMenuItemProps[] = []
        for (const item of database) {
          // 过滤代码中无效的一级菜单项
          if (InvalidFirstMenuItem.indexOf(item.menuName) > -1) continue

          const menus: DatabaseMenuItemProps = { ...item }
          if (item.children && item.children.length > 0) {
            menus.children = item.children.filter(
              // 过滤代码中无效的二级菜单项
              (item) => InvalidPageMenuItem.indexOf(item.menuName) === -1,
            )
          }
          caches.push(menus)
        }
        // 过滤掉用户删除的系统内定菜单
        let filterLocal: PublicRouteMenuProps[] = []
        getRemoteValue(RemoteGV.UserDeleteMenu)
          .then((val) => {
            if (val !== '{}') {
              let filters: string[] = []
              try {
                filters = (JSONParseLog(val, { page: 'PublicMenu', fun: 'UserDeleteMenu' }) || {})['public'] || []
              } catch (error) {}
              for (const item of PublicCommonPlugins) {
                if (filters.includes(item.label)) continue
                const menu: PublicRouteMenuProps = { ...item, children: [] }
                if (item.children && item.children.length > 0) {
                  for (const subitem of item.children) {
                    const menuname =
                      subitem.page === YakitRoute.Plugin_OP ? subitem.yakScripName || subitem.label : subitem.label
                    if (!filters.includes(`${item.label}-${menuname}`)) {
                      menu.children?.push({ ...subitem })
                    }
                  }
                }
                filterLocal.push(menu)
              }
            } else {
              filterLocal = [...PublicCommonPlugins]
            }
          })
          .catch(() => {
            filterLocal = [...PublicCommonPlugins]
          })
          .finally(() => {
            // menus-前端渲染使用的数据;isUpdate-是否需要更新数据库;pluginName-需要下载的插件名
            const { menus, isUpdate, pluginName } = publicUnionMenus(filterLocal, caches)
            if (isInitRef.current) {
              isInitRef.current = false
              if (pluginName.length > 0) batchDownloadPlugin(menus, pluginName)
              else {
                setPluginMenu(menus)
                setTimeout(() => setLoading(false), 300)
              }
              if (isUpdate) updateMenus(menus)
            } else {
              if (isUpdate) updateMenus(menus)
              else setTimeout(() => setLoading(false), 300)
              setPluginMenu(menus)
            }
          })
      })
      .catch((e) => {
        yakitNotify('error', `${t('Layout.PublicMenu.getUserMenuFailed')}${e}`)
        setTimeout(() => setLoading(false), 300)
      })
  })
  /**
   * @name 批量下载插件
   * @param menus 常用插件数据
   * @param pluginName 需要下载的插件名合集
   */
  const batchDownloadPlugin = useMemoizedFn((menus: EnhancedPublicRouteMenuProps[], pluginName: string[]) => {
    ipcRenderer
      .invoke('DownloadOnlinePluginByPluginName', {
        ScriptNames: pluginName,
        Token: userInfo.token,
      })
      .then((rsp: DownloadOnlinePluginByScriptNamesResponse) => {
        if (rsp.Data.length > 0) {
          // 整理插件名和插件内容的对应关系
          const pluginToinfo: Record<string, { ScriptName: string; Id: string; HeadImg: string }> = {}
          for (const item of rsp.Data) pluginToinfo[item.ScriptName] = item

          // 更新菜单数据里的id和头像
          menus.forEach((item) => {
            if (item.children && item.children.length > 0) {
              item.children.forEach((subItem) => {
                if (subItem.page === YakitRoute.Plugin_OP && pluginToinfo[subItem.yakScripName || subItem.menuName]) {
                  subItem.yakScriptId = +pluginToinfo[subItem.yakScripName || subItem.menuName].Id || 0
                  subItem.headImg = pluginToinfo[subItem.yakScripName || subItem.menuName].HeadImg || ''
                }
              })
            }
          })
          setPluginMenu(menus)
        }
      })
      .catch((err) => {
        yakitNotify('error', t('Layout.HeardMenu.downloadMenuPluginFailed') + err)
      })
      .finally(() => {
        setTimeout(() => setLoading(false), 300)
      })
  })

  /** 更新数据库菜单数据(全部) */
  const updateMenus = useMemoizedFn((data: EnhancedPublicRouteMenuProps[]) => {
    const menus = publicConvertDatabase(data)

    ipcRenderer
      .invoke('DeleteAllNavigation', { Mode: CodeGV.PublicMenuModeValue })
      .then(() => {
        ipcRenderer
          .invoke('AddToNavigation', { Data: menus })
          .then((rsp) => {})
          .catch((e) => {
            yakitNotify('error', `${t('Layout.HeardMenu.saveMenuFailed')}${e}`)
          })
          .finally(() => {
            setTimeout(() => setLoading(false), 300)
          })
      })
      .catch((e: any) => {
        yakitNotify('error', `${t('Layout.HeardMenu.updateMenuFailed')}${e}`)
        setTimeout(() => setLoading(false), 300)
      })
  })

  /** 插件菜单-检查插件的可用性 */
  const onCheckPlugin = useMemoizedFn((info: RouteToPageProps, source: string) => {
    if (!info.pluginName) return
    if (info.pluginId === 0) {
      onOpenDownModal(info, source)
      return
    }

    grpcFetchLocalPluginDetail({ Name: info.pluginName }, true)
      .then((i: YakScript) => {
        const lastId = +i.Id || 0
        // 插件不存在于本地数据库中
        if (lastId === 0) {
          updateSingleMenu({ pluginName: i.ScriptName, pluginId: 0, headImg: '' }, source)
          onOpenDownModal(info, source)
          return
        }
        // 打开页面
        onMenuSelect({
          ...info,
          pluginId: info.pluginId !== lastId ? lastId : info.pluginId,
        })
        // 插件id被更新，需同步更新前端菜单数据里的id和headimg
        if (info.pluginId !== lastId) {
          updateSingleMenu({ pluginName: i.ScriptName, pluginId: lastId, headImg: i.HeadImg || '' }, source)
        }
      })
      .catch((err) => onOpenDownModal(info, source))
  })
  /** 更新前端菜单数据(单项) */
  const updateSingleMenu = useMemoizedFn(
    (info: { pluginName: string; pluginId: number; headImg: string }, source: string) => {
      if (source === 'route') {
        const data = { ...pluginToId }
        data[info.pluginName as any] = info.pluginId
        setPluginToId(data)
        setNewPluginToId(data)
      } else {
        const menus = [...pluginMenu]
        menus.forEach((item) => {
          ;(item.children || []).forEach((subItem) => {
            if (subItem.yakScripName === info.pluginName) {
              subItem.yakScriptId = info.pluginId
              subItem.headImg = info.headImg
            }
          })
        })
        setPluginMenu(menus)
      }
    },
  )
  /** 下载单个插件菜单 */
  const singleDownloadPlugin = useMemoizedFn((menuItem: RouteToPageProps, source: string, callback?: () => any) => {
    ipcRenderer
      .invoke('DownloadOnlinePluginByPluginName', {
        ScriptNames: [menuItem.pluginName],
        Token: userInfo.token,
      })
      .then((rsp: DownloadOnlinePluginByScriptNamesResponse) => {
        if (rsp.Data.length > 0) {
          const info = rsp.Data[0]
          // 打开页面
          onMenuSelect({
            route: YakitRoute.Plugin_OP,
            pluginName: info.ScriptName || menuItem.pluginName,
            pluginId: +info.Id || 0,
          })
          updateSingleMenu({ pluginName: info.ScriptName, pluginId: +info.Id || 0, headImg: info.HeadImg }, source)
        } else {
          yakitNotify('error', t('Layout.PublicMenu.pluginNotAvailableOnline'))
        }
        if (callback) setTimeout(() => callback(), 200)
      })
      .catch((err) => yakitNotify('error', t('Layout.HeardMenu.downloadMenuPluginFailed') + err))
  })
  /** 插件菜单未下载提示框 */
  const onOpenDownModal = useMemoizedFn((menuItem: RouteToPageProps, source: string) => {
    if (!menuItem.pluginName) return
    const showName =
      routeToName.current.get(routeConvertKey(menuItem.route, menuItem.pluginName || '')) || menuItem.pluginName
    const m = YakitModalConfirm({
      width: 420,
      closable: false,
      title: (modalT) => modalT('Layout.HeardMenu.pluginLoadFailed'),
      showConfirmLoading: true,
      type: 'white',
      content: (modalT) => (
        <div className={styles['modal-content']}>
          {showName}
          {modalT('Layout.HeardMenu.menuMissing')}
          <span className={styles['menuItem-yakScripName']}>{menuItem.pluginName}</span>
          {modalT('Layout.HeardMenu.plugin')}
        </div>
      ),
      onOkText: (modalT) => modalT('YakitButton.redownload'),
      onOk: () => {
        singleDownloadPlugin(menuItem, source, () => {
          // 下载插件成功，自动销毁弹框
          m.destroy()
        })
      },
    })
  })

  // 菜单的点击回调
  const onClickMenu = useMemoizedFn((route: RouteToPageProps, source: string) => {
    if (route.route !== YakitRoute.Plugin_OP) onMenuSelect(route)
    else {
      if (!route.pluginName) return
      onCheckPlugin(route, source)
    }
  })

  // yakit 安全专家模式 左侧菜单点击
  const onClickSecurityExpertMenu = useMemoizedFn((route: RouteToPageProps) => {
    // mini-yakit: keep the icon/layout, but only Web Fuzzer is actionable.
    if (route.route !== YakitRoute.HTTPFuzzer) return
    onMenuSelect({ route: route.route })
  })

  const isSecurityExpert = useMemo(() => {
    return isCommunityYakit() && softMode === YakitModeEnum.SecurityExpert
  }, [softMode])

  return (
    <div className={styles['public-menu-wrapper']}>
      <div className={styles['first-menu-wrapper']}>
        {isSecurityExpert ? (
          <div className={styles['menu-wrapper-left']}>
            <OrdinaryMenu menuList={getSecurityExpertLeftMenu()} onMenuSelect={onClickSecurityExpertMenu} />
            <div style={{ pointerEvents: 'none' }}>
              <ManagementTab hideIcon />
            </div>
            <div style={{ pointerEvents: 'none' }}>
              <MenuPlugin
                loading={loading}
                pluginList={pluginMenu}
                onMenuSelect={(route) => onClickMenu(route, 'plugin')}
                onRestore={() => {
                  isInitRef.current = true
                }}
              >
                <YakitButton type="secondary2" className={styles['button-border']}>
                  {t('Layout.MenuPlugin.commonPlugins')}
                </YakitButton>
              </MenuPlugin>
            </div>
          </div>
        ) : (
          <div className={styles['first-menu-body']}>
            {defaultMenu.map((item, index) => {
              return (
                <div
                  key={`${item.menuName}-${index}`}
                  className={classNames(styles['menu-opt'], {
                    [styles['active-menu-opt']]: activeMenu === index,
                  })}
                  title={item.labelUi ? t(item.labelUi) : item.label}
                  style={{ cursor: 'default' }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 0 }}>
                    {getModeIcon(item.label)}
                  </span>
                </div>
              )
            })}
          </div>
        )}
        <div className={styles['first-menu-extra-wrapper']} style={{ pointerEvents: 'none' }}>
          <ExtraMenu onMenuSelect={() => {}} isSecurityExpert={isSecurityExpert} />
        </div>
      </div>

      <div className={styles['second-menu-wrapper']}>
        <div
          className={styles['second-menu-body']}
          style={{
            flex: 1,
            overflow: 'hidden',
            gap: isSecurityExpert ? 0 : 8,
          }}
        >
          {!!defaultMenu[activeMenu] && (
            <MenuMode
              mode={defaultMenu[activeMenu]?.label}
              pluginToId={pluginToId}
              onMenuSelect={(route) => onClickMenu(route, 'route')}
            />
          )}
        </div>
        <Tooltip title={t('UILayout.hideMenu')}>
          <div
            className={styles['menu-toggle-bar']}
            aria-label={t('UILayout.hideMenu')}
            aria-busy={isMenuVisibilityLoading}
            aria-disabled={isMenuVisibilityLoading}
            onClick={() => {
              if (isMenuVisibilityLoading || !isMenuVisible) return
              toggleMenuVisibility()
            }}
          >
            <MenuCollapseIcon size={16} />
          </div>
        </Tooltip>
      </div>
    </div>
  )
})

export default PublicMenu
