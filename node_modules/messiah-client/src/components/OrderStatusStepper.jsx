import React, { useMemo } from 'react'
import Box from '@mui/material/Box'
import Stepper from '@mui/material/Stepper'
import Step from '@mui/material/Step'
import StepLabel from '@mui/material/StepLabel'
import Typography from '@mui/material/Typography'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import LocalShippingIcon from '@mui/icons-material/LocalShipping'
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong'
import SettingsIcon from '@mui/icons-material/Settings'
import TaskAltIcon from '@mui/icons-material/TaskAlt'
import CardGiftcardIcon from '@mui/icons-material/CardGiftcard'

export default function OrderStatusStepper({ status, orderType }){
  const steps = useMemo(()=>{
    const isPickup = orderType === 'Pickup'
    return [
      { key:'Pending', label:'Order Placed', sub:'We have received your order.', icon: <ReceiptLongIcon fontSize="small"/> },
      { key:'Preparing', label:'Order Processed', sub:'We are preparing your order.', icon: <SettingsIcon fontSize="small"/> },
      { key:'Ready', label: isPickup ? 'Ready to Pickup' : 'Ready to Deliver', sub: isPickup ? 'Your order is ready for pickup.' : 'Your order is ready to deliver.', icon: isPickup ? <CardGiftcardIcon fontSize="small"/> : <TaskAltIcon fontSize="small"/> },
  { key:'Out for Delivery', label:'For delivery', sub:'Your order is on the way.', icon: <LocalShippingIcon fontSize="small"/>, hidden: isPickup },
      { key:'Delivered', label: isPickup ? 'Completed' : 'Delivered', sub: isPickup ? 'Order picked up.' : 'Order delivered.', icon: <CheckCircleIcon fontSize="small"/> },
    ].filter(s=> !s.hidden)
  },[orderType])

  const activeIndex = Math.max(0, steps.findIndex(s=> s.key === status))

  return (
    <Box sx={{ maxWidth: 520 }}>
      <Stepper activeStep={activeIndex} orientation="vertical" nonLinear>
        {steps.map((s, idx)=> {
          const isDone = idx < activeIndex
          const isActive = idx === activeIndex
          const isPending = idx > activeIndex
          const iconColor = isDone ? 'success.main' : (isActive ? 'primary.main' : 'grey.400')
          const labelColor = isDone ? 'success.main' : (isActive ? 'text.primary' : 'text.disabled')
          const subColor = isDone ? 'success.dark' : (isActive ? 'text.secondary' : 'grey.500')
          return (
            <Step key={s.key} completed={isDone} expanded>
              <StepLabel
                icon={s.icon}
                optional={
                  <Box sx={{ mt: 0.25 }}>
                    <Typography sx={{ color: subColor }} fontSize={14}>{s.sub}</Typography>
                    {/* Short divider (not end-to-end), skip after last step */}
                    {idx < steps.length - 1 && (
                      <Box sx={{ height: 1, bgcolor: 'divider', borderRadius: 1, width: '85%', mt: 1, mb: 0.5, ml: 4 }} />
                    )}
                  </Box>
                }
                sx={{
                  '& .MuiStepLabel-iconContainer': { color: iconColor },
                  '& .MuiStepLabel-label': { color: labelColor, fontWeight: 800 },
                }}
                StepIconProps={{
                  sx: {
                    color: iconColor,
                  }
                }}
              >
                <Typography sx={{ color: labelColor }} fontWeight={800}>{s.label}</Typography>
              </StepLabel>
            </Step>
          )
        })}
      </Stepper>
    </Box>
  )
}
