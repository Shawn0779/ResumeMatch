// One shared factory lets esbuild emit children as arguments, keeping the
// self-contained browser and offline bundles small without a second JSX runtime.
import {createElement, Fragment} from 'react'
export const jsxElement = createElement, jsxFragment = Fragment
