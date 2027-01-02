import {useLayoutEffect,useRef,type ReactNode} from "react";
import "./ImageEditorModal.css";

type Props={label:string;className:string;applying:boolean;onClose:()=>void;children:ReactNode};
const tabbable="button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex]:not([tabindex='-1'])";

// Keep the editor mounted beneath the dialog. The backdrop deliberately does
// not dismiss unsaved masks/effects, and application cannot be interrupted.
export default function ImageEditorModal({label,className,applying,onClose,children}:Props){
  const panel=useRef<HTMLDivElement>(null);
  const latest=useRef({applying,onClose});latest.current={applying,onClose};
  useLayoutEffect(()=>{
    const node=panel.current;if(!node)return;
    const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
    node.focus({preventScroll:true});
    function tab(e:KeyboardEvent){
      if(e.key!=="Tab"||e.defaultPrevented)return;
      // ColorField is a body portal. Treat it as the active nested dialog.
      const scope=document.querySelector<HTMLElement>(".color-popover")??node!;
      const items=Array.from(scope.querySelectorAll<HTMLElement>(tabbable)).filter(el=>el.tabIndex>=0&&!el.closest("[inert],[hidden]")&&el.getClientRects().length>0&&getComputedStyle(el).visibility!=="hidden");
      if(!items.length){e.preventDefault();node!.focus({preventScroll:true});return;}
      const current=items.indexOf(document.activeElement as HTMLElement),next=e.shiftKey?(current<=0?items.length-1:current-1):(current<0||current===items.length-1?0:current+1);
      e.preventDefault();items[next].focus();
    }
    function escape(e:KeyboardEvent){
      if(e.key!=="Escape"||e.defaultPrevented||document.querySelector(".color-popover"))return;
      e.preventDefault();e.stopPropagation();if(!latest.current.applying)latest.current.onClose();
    }
    window.addEventListener("keydown",tab,true);window.addEventListener("keydown",escape);
    return()=>{
      window.removeEventListener("keydown",tab,true);window.removeEventListener("keydown",escape);
      // A cutout can transition immediately into the effects dialog; do not
      // move focus behind that dialog on the previous dialog's cleanup.
      requestAnimationFrame(()=>{
        if(document.querySelector(".image-editor-dialog"))return;
        if(previous?.isConnected&&!previous.closest("[inert]")&&previous!==document.body)previous.focus({preventScroll:true});
      });
    };
  },[]);
  return <div className="image-editor-backdrop" onPointerDown={e=>{if(e.target===e.currentTarget)e.preventDefault();}}
    onDragOver={e=>e.preventDefault()} onDrop={e=>e.preventDefault()}>
    <div ref={panel} className={"image-editor-dialog "+className} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}>
      {children}
    </div>
  </div>;
}
