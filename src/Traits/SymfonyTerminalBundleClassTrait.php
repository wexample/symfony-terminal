<?php

namespace Wexample\SymfonyTerminal\Traits;

use Wexample\SymfonyHelpers\Traits\BundleClassTrait;
use Wexample\SymfonyTerminal\WexampleSymfonyTerminalBundle;

trait SymfonyTerminalBundleClassTrait
{
    use BundleClassTrait;

    public static function getBundleClassName(): string
    {
        return WexampleSymfonyTerminalBundle::class;
    }
}
