import {glassSurfaces} from '../ui/glass.mts'

// Public pages share the optical material, without the workspace's mobile navigation.
const header = document.querySelector('header')
if (header && typeof matchMedia==='function') glassSurfaces(header)
